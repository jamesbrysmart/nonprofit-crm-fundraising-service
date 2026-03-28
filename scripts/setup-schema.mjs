import dotenv from 'dotenv';
import fetch from 'node-fetch';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const DEBUG = String(process.env.SETUP_SCHEMA_DEBUG || '').toLowerCase() === 'true';
const DEFAULT_TIMEOUT_MS = Number.parseInt(process.env.SETUP_SCHEMA_TIMEOUT_MS || '', 10) || 20_000;
const DEFAULT_MAX_RETRIES = Number.parseInt(process.env.SETUP_SCHEMA_MAX_RETRIES || '', 10) || 5;
const DEFAULT_RETRY_BASE_DELAY_MS =
  Number.parseInt(process.env.SETUP_SCHEMA_RETRY_BASE_DELAY_MS || '', 10) || 500;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function redactSecrets(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (typeof value !== 'object') return value;

  const redacted = {};
  for (const [key, raw] of Object.entries(value)) {
    if (
      /key|secret|password|token|auth|encryption/i.test(key) &&
      typeof raw === 'string' &&
      raw.length > 0
    ) {
      redacted[key] = '***';
    } else {
      redacted[key] = redactSecrets(raw);
    }
  }
  return redacted;
}

function shouldRetryError(error) {
  const message = error instanceof Error ? error.message : String(error);
  const code = error && typeof error === 'object' ? error.code : undefined;
  return (
    message.toLowerCase().includes('socket hang up') ||
    message.toLowerCase().includes('econnreset') ||
    message.toLowerCase().includes('timeout') ||
    message.toLowerCase().includes('timed out') ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'EAI_AGAIN' ||
    code === 'ENOTFOUND'
  );
}

function shouldRetryStatus(status) {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function fetchWithRetry(url, init, options = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS;

  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timeout);

      if (!response.ok && shouldRetryStatus(response.status) && attempt < maxRetries) {
        const delayMs = baseDelayMs * 2 ** (attempt - 1);
        if (DEBUG) {
          console.log(
            `WARN: ${init?.method || 'GET'} ${url} -> HTTP ${response.status}; retrying in ${delayMs}ms (attempt ${attempt}/${maxRetries})`,
          );
        }
        await sleep(delayMs);
        continue;
      }

      return response;
    } catch (error) {
      clearTimeout(timeout);
      lastError = error;
      if (!shouldRetryError(error) || attempt >= maxRetries) {
        throw error;
      }
      const delayMs = baseDelayMs * 2 ** (attempt - 1);
      if (DEBUG) {
        const message = error instanceof Error ? error.message : String(error);
        console.log(
          `WARN: ${init?.method || 'GET'} ${url} failed: ${message}; retrying in ${delayMs}ms (attempt ${attempt}/${maxRetries})`,
        );
      }
      await sleep(delayMs);
    }
  }

  throw lastError;
}

// --- Environment loading (quiet by default; enable SETUP_SCHEMA_DEBUG=true for diagnostics) ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const localEnvPath = path.resolve(__dirname, '..', '.env');
const rootEnvPath = path.resolve(__dirname, '..', '..', '..', '.env');
const envCandidates = [
  process.env.TWENTY_ENV_PATH ? path.resolve(process.env.TWENTY_ENV_PATH) : null,
  localEnvPath,
  rootEnvPath,
].filter(Boolean);
const envFilePath = envCandidates[0];
console.log('Script execution started.');
if (DEBUG) {
  console.log(`Script path: ${__filename}`);
  console.log(`Script dirname: ${__dirname}`);
  console.log(`Env candidates: ${envCandidates.join(', ')}`);
  console.log(`Calculated .env path: ${envFilePath}`);
  console.log(`Current working directory (process.cwd()): ${process.cwd()}`);
}

let resolvedEnvPath = null;
for (const candidate of envCandidates) {
  const result = dotenv.config({ path: candidate, debug: false });
  if (result.error) {
    if (DEBUG) {
      console.warn(`WARN: failed to load ${candidate}:`, result.error.message);
    }
    continue;
  }
  resolvedEnvPath = candidate;
  if (DEBUG) {
    console.log(`Loaded env file: ${candidate}`);
    if (result.parsed) {
      console.log('Dotenv parsed keys:', Object.keys(result.parsed));
      console.log('Dotenv parsed (redacted):', redactSecrets(result.parsed));
    }
  }
  if (process.env.TWENTY_API_KEY) {
    break;
  }
}
if (DEBUG) {
  const apiKey = process.env.TWENTY_API_KEY;
  console.log(
    `TWENTY_API_KEY present: ${apiKey ? `yes (len=${apiKey.length})` : 'no'}`,
  );
  console.log(`Resolved env path: ${resolvedEnvPath || 'none'}`);
}

const TWENTY_REST_METADATA_URL = process.env.TWENTY_METADATA_BASE_URL
  ? process.env.TWENTY_METADATA_BASE_URL.replace(/\/$/, '')
  : 'http://localhost:3000/rest/metadata';
const TWENTY_GRAPHQL_METADATA_URL = process.env.TWENTY_METADATA_GRAPHQL_URL
  ? process.env.TWENTY_METADATA_GRAPHQL_URL
  : 'http://localhost:3000/metadata';
const API_KEY = process.env.TWENTY_API_KEY;
let objectCache = null;

async function fetchAllObjects() {
  if (objectCache) {
    return objectCache;
  }

  const url = `${TWENTY_REST_METADATA_URL}/objects`;
  const headers = {
    'Authorization': `Bearer ${API_KEY}`,
  };

  const response = await fetchWithRetry(url, { method: 'GET', headers });
  const result = await response.json();

  if (!response.ok) {
    console.error('Failed to fetch objects:');
    console.error(JSON.stringify(result, null, 2));
    const messages = result?.messages || result?.message;
    throw new Error(`REST API Error: ${messages || response.statusText}`);
  }

  const objects = result?.data?.objects || result?.data || [];
  const byId = new Map();
  const byName = new Map();

  for (const object of objects) {
    if (object?.id) {
      byId.set(object.id, object);
    }
    if (object?.nameSingular) {
      byName.set(object.nameSingular, object);
    }
  }

  objectCache = { list: objects, byId, byName };
  return objectCache;
}

async function restCall(method, endpoint, payload) {
  const url = `${TWENTY_REST_METADATA_URL}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${API_KEY}`,
  };

  const init = {
    method,
    headers,
  };

  if (payload !== undefined) {
    init.body = JSON.stringify(payload);
  }

  if (DEBUG) {
    console.log(`Calling REST API: ${method} ${url} with payload:`, payload);
  } else {
    const hint =
      payload && typeof payload === 'object' && 'name' in payload
        ? ` name=${payload.name}`
        : '';
    console.log(`Calling REST API: ${method} ${endpoint}${hint}`);
  }

  const response = await fetchWithRetry(url, init);
  const resultText = await response.text();
  let parsed;

  try {
    parsed = resultText ? JSON.parse(resultText) : {};
  } catch (parseError) {
    console.error('Failed to parse response body:', resultText);
    throw parseError;
  }

  if (!response.ok) {
    const messages = parsed?.messages || parsed?.message;
    const errorDetails = Array.isArray(messages) ? messages.join(', ') : messages;
    const customError = new Error(`REST API Error: ${errorDetails || response.statusText}`);
    customError.response = parsed;
    throw customError;
  }

  if (DEBUG) {
    console.log('Success:', JSON.stringify(parsed, null, 2), '\n');
  }
  return parsed;
}

async function findObjectByNameSingular(nameSingular) {
  if (DEBUG) {
    console.log(`Fetching all objects to find: ${nameSingular}`);
  }
  const { byName } = await fetchAllObjects();
  const foundObject = byName.get(nameSingular);
  if (foundObject) {
    if (DEBUG) {
      console.log(`Found object ${nameSingular} with ID: ${foundObject.id}`);
    }
    return foundObject.id;
  }
  
  if (DEBUG) {
    console.log(`Object ${nameSingular} not found.`);
  }
  return null;
}

async function findFieldByNameAndObject(name, objectMetadataId) {
  if (DEBUG) {
    console.log(`Fetching object ${objectMetadataId} fields to find ${name}`);
  }
  const { byId } = await fetchAllObjects();
  const object = byId.get(objectMetadataId);
  if (!object) {
    return undefined;
  }
  const fields = object.fields || [];
  return fields.find((field) => field.name === name);
}

async function ensureObject(objectData) {
  const existingId = await findObjectByNameSingular(objectData.nameSingular);
  if (existingId) {
    console.log(`Object ${objectData.nameSingular} already exists. Using ID ${existingId}.`);
    return existingId;
  }

  console.log(`Creating object: ${objectData.nameSingular}`);
  const response = await restCall('POST', '/objects', objectData);
  const createdId = response?.data?.createOneObject?.id;
  if (!createdId) {
    throw new Error(`Failed to create object ${objectData.nameSingular}; missing id in response`);
  }
  objectCache = null;
  return createdId;
}

async function createField(fieldData) {
  const existingField = await findFieldByNameAndObject(
    fieldData.name,
    fieldData.objectMetadataId,
  );
  if (existingField) {
    console.log(`Field ${fieldData.name} already exists. Skipping.`);
    return existingField;
  }

  console.log(`Creating field: ${fieldData.name} for object ID: ${fieldData.objectMetadataId}`);
  try {
    return await restCall('POST', '/fields', fieldData);
  } catch (error) {
    const messages = error.response?.messages;
    const messageList = Array.isArray(messages)
      ? messages
      : typeof messages === 'string'
        ? [messages]
        : [];
    if (messageList.some(msg => msg.includes('Field already exists') || msg.includes('is not available'))) {
      console.log(`Field ${fieldData.name} already exists. Skipping.`);
      return null;
    }
    throw error;
  }
}

async function graphQLCall(payload) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };

  if (DEBUG) {
    console.log(`GraphQL metadata call payload: ${JSON.stringify(payload)}`);
  }

  const response = await fetchWithRetry(TWENTY_GRAPHQL_METADATA_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const resultText = await response.text();
  let parsed;

  try {
    parsed = resultText ? JSON.parse(resultText) : {};
  } catch (error) {
    console.error('Failed to parse GraphQL response body:', resultText);
    throw error;
  }

  if (!response.ok || parsed.errors) {
    const errors = parsed.errors?.map((e) => e.message).join(', ');
    throw new Error(errors || response.statusText);
  }

  return parsed;
}

async function ensureRelationField({ name, label, objectMetadataId, relationCreationPayload }) {
  const existing = await findFieldByNameAndObject(name, objectMetadataId);
  if (existing) {
    console.log(`Relation field ${name} already exists on object ${objectMetadataId}. Skipping.`);
    return existing;
  }

  const payload = {
    query: `
      mutation CreateRelationField($input: CreateOneFieldMetadataInput!) {
        createOneField(input: $input) {
          id
          name
          type
          relation {
            type
            targetObjectMetadata {
              id
              nameSingular
            }
            targetFieldMetadata {
              id
              name
              label
            }
          }
        }
      }
    `,
    variables: {
      input: {
        field: {
          type: 'RELATION',
          name,
          label,
          objectMetadataId,
          relationCreationPayload,
        },
      },
    },
  };

  try {
    const result = await graphQLCall(payload);
    console.log(`Created relation field ${name}:`, JSON.stringify(result.data.createOneField, null, 2));
    return result.data.createOneField;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('not available') || message.includes('already exists')) {
      console.log(`Relation field ${name} already exists or reserved. Skipping creation.`);
      return undefined;
    }
    throw error;
  }
}

async function main() {
  if (!API_KEY) {
    console.error('Error: TWENTY_API_KEY environment variable is not set.');
    process.exit(1);
  }

  console.log('--- Setting up Fundraising Capability Object ---');
  const fundraisingCapabilityObjectId = await ensureObject({
    nameSingular: 'fundraisingCapability',
    namePlural: 'fundraisingCapabilities',
    labelSingular: 'Fundraising Capability',
    labelPlural: 'Fundraising Capabilities',
    icon: 'IconToggleLeft',
    description:
      'Workspace-scoped capability registry for optional fundraising modules and enhancements.',
  });

  const fundraisingCapabilityFields = [
    { name: 'key', label: 'Key', type: 'TEXT' },
    { name: 'isEnabled', label: 'Is Enabled', type: 'BOOLEAN' },
  ];

  for (const field of fundraisingCapabilityFields) {
    await createField({
      objectMetadataId: fundraisingCapabilityObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Setting up Fund Object ---');
  const fundObjectId = await ensureObject({
    nameSingular: 'fund',
    namePlural: 'funds',
    labelSingular: 'Fund',
    labelPlural: 'Funds',
    icon: 'IconCoinPound',
    description:
      'A restricted or unrestricted designation used to classify fundraising gifts.',
  });

  const fundFields = [
    { name: 'code', label: 'Code', type: 'TEXT' },
    { name: 'description', label: 'Description', type: 'TEXT' },
    { name: 'isActive', label: 'Is Active', type: 'BOOLEAN' },
  ];

  for (const field of fundFields) {
    await createField({
      objectMetadataId: fundObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Setting up Appeal Object ---');
  const appealObjectId = await ensureObject({
    nameSingular: 'appeal',
    namePlural: 'appeals',
    labelSingular: 'Appeal',
    labelPlural: 'Appeals',
    icon: 'IconSpeakerphone',
    description:
      'A fundraising appeal used for attribution, goals, and performance tracking.',
  });

  const appealFields = [
    { name: 'appealType', label: 'Appeal Type', type: 'TEXT' },
    { name: 'description', label: 'Description', type: 'TEXT' },
    { name: 'startDate', label: 'Start Date', type: 'DATE' },
    { name: 'endDate', label: 'End Date', type: 'DATE' },
    { name: 'goalAmount', label: 'Goal Amount', type: 'CURRENCY' },
    { name: 'targetSolicitedCount', label: 'Target Solicited Count', type: 'NUMBER' },
    { name: 'budgetAmount', label: 'Budget Amount', type: 'CURRENCY' },
    { name: 'raisedAmount', label: 'Raised Amount', type: 'CURRENCY' },
    { name: 'giftCount', label: 'Gift Count', type: 'NUMBER' },
    { name: 'donorCount', label: 'Donor Count', type: 'NUMBER' },
    { name: 'responseRate', label: 'Response Rate', type: 'NUMBER' },
    { name: 'costPerPound', label: 'Cost per £', type: 'NUMBER' },
    { name: 'lastGiftAt', label: 'Last Gift At', type: 'DATE_TIME' },
  ];

  for (const field of appealFields) {
    await createField({
      objectMetadataId: appealObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Setting up Gift Object ---');
  const giftObjectId = await ensureObject({
    nameSingular: "gift",
    namePlural: "gifts",
    labelSingular: "Gift",
    labelPlural: "Gifts",
    icon: "IconGift",
    description: "A single donation made by a contact to an appeal."
  });

  const giftFields = [
    { name: "amount", label: "Amount", type: "CURRENCY" },
    { name: "feeAmount", label: "Fee Amount", type: "CURRENCY" },
    {
      name: "giftDate",
      label: "Gift Date",
      type: "DATE",
      description:
        "Date the donor made the gift (not record entry, bank settlement, or payout date). For recurring gifts, this is the installment date.",
    },
    { name: "externalId", label: "External ID", type: "TEXT" },
    { name: "paymentMethod", label: "Payment Method", type: "TEXT" },
    { name: "donorFirstName", label: "Donor First Name", type: "TEXT" },
    { name: "donorLastName", label: "Donor Last Name", type: "TEXT" },
    { name: "donorEmail", label: "Donor Email", type: "TEXT" },
    { name: "provider", label: "Provider", type: "TEXT" },
    { name: "providerPaymentId", label: "Provider Payment ID", type: "TEXT" },
    { name: "intakeSource", label: "Intake Source", type: "TEXT" },
    { name: "notes", label: "Notes", type: "TEXT" },
    { name: "recurringStatus", label: "Recurring Status Snapshot", type: "TEXT" },
    { name: "recurringMetadata", label: "Recurring Metadata", type: "RAW_JSON" },
    { name: "giftIntent", label: "Gift Intent", type: "TEXT" },
    { name: "isInKind", label: "Is In-Kind", type: "BOOLEAN" },
    { name: "inKindDescription", label: "In-Kind Description", type: "TEXT" },
    { name: "estimatedValue", label: "Estimated Value", type: "NUMBER" },
    { name: "giftAidStatus", label: "Gift Aid Status", type: "TEXT" },
    { name: "giftAidReasonCode", label: "Gift Aid Reason Code", type: "TEXT" },
    { name: "giftAidDecisionSource", label: "Gift Aid Decision Source", type: "TEXT" },
    { name: "giftAidLastEvaluatedAt", label: "Gift Aid Last Evaluated At", type: "DATE_TIME" },
    { name: "receiptStatus", label: "Receipt Status", type: "TEXT" },
    { name: "receiptSentAt", label: "Receipt Sent At", type: "DATE_TIME" },
    { name: "receiptPolicyApplied", label: "Receipt Policy Applied", type: "TEXT" },
    { name: "receiptChannel", label: "Receipt Channel", type: "TEXT" },
    { name: "receiptTemplateVersion", label: "Receipt Template Version", type: "TEXT" },
    { name: "receiptError", label: "Receipt Error", type: "TEXT" },
    { name: "receiptDedupeKey", label: "Receipt Dedupe Key", type: "TEXT" },
  ];

  for (const field of giftFields) {
    await createField({
      objectMetadataId: giftObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Ensuring Person Rollup Fields ---');
  const personObjectId = await findObjectByNameSingular('person');
  if (!personObjectId) {
    throw new Error('Unable to locate core Person object via metadata API; cannot create rollup fields.');
  }

  const personRollupFields = [
    { name: 'lifetimeGiftAmount', label: 'Lifetime Gift Amount', type: 'CURRENCY' },
    { name: 'lifetimeGiftCount', label: 'Lifetime Gift Count', type: 'NUMBER' },
    { name: 'lastGiftDate', label: 'Last Gift Date', type: 'DATE' },
    { name: 'firstGiftDate', label: 'First Gift Date', type: 'DATE' },
    { name: 'yearToDateGiftAmount', label: 'Year-To-Date Gift Amount', type: 'CURRENCY' },
    { name: 'yearToDateGiftCount', label: 'Year-To-Date Gift Count', type: 'NUMBER' },
  ];

  for (const field of personRollupFields) {
    await createField({
      objectMetadataId: personObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Ensuring Company Rollup Fields ---');
  const companyObjectId = await findObjectByNameSingular('company');
  if (!companyObjectId) {
    throw new Error('Unable to locate core Company object via metadata API; cannot create company rollup fields.');
  }

  const companyRollupFields = [
    { name: 'lifetimeGiftAmount', label: 'Lifetime Gift Amount', type: 'CURRENCY' },
    { name: 'lifetimeGiftCount', label: 'Lifetime Gift Count', type: 'NUMBER' },
    { name: 'firstGiftDate', label: 'First Gift Date', type: 'DATE' },
    { name: 'lastGiftDate', label: 'Last Gift Date', type: 'DATE' },
    { name: 'yearToDateGiftAmount', label: 'Year-To-Date Gift Amount', type: 'CURRENCY' },
    { name: 'yearToDateGiftCount', label: 'Year-To-Date Gift Count', type: 'NUMBER' },
  ];

  for (const field of companyRollupFields) {
    await createField({
      objectMetadataId: companyObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Ensuring Opportunity Fields ---');
  const opportunityObjectId = await findObjectByNameSingular('opportunity');
  if (!opportunityObjectId) {
    throw new Error('Unable to locate core Opportunity object via metadata API; cannot create opportunity fields.');
  }

  const opportunityFields = [
    { name: 'opportunityType', label: 'Opportunity Type', type: 'TEXT' },
    { name: 'giftsCount', label: 'Gifts Count', type: 'NUMBER' },
    { name: 'giftsReceivedAmount', label: 'Gifts Received Amount', type: 'CURRENCY' },
  ];

  for (const field of opportunityFields) {
    await createField({
      objectMetadataId: opportunityObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }
  console.log(
    'NOTE: Default Fund / Default Appeal lookups on Opportunity must still be created manually via the Twenty UI (see docs/METADATA_RUNBOOK.md).',
  );

  console.log('--- Ensuring Person Household Fields ---');
  await createField({
    objectMetadataId: personObjectId,
    name: 'mailingAddress',
    label: 'Mailing Address',
    type: 'ADDRESS',
    isNullable: true,
  });

  console.log('--- Setting up Household Object ---');
  const householdObjectId = await ensureObject({
    nameSingular: 'household',
    namePlural: 'households',
    labelSingular: 'Household',
    labelPlural: 'Households',
    icon: 'IconUsersGroup',
    description: 'Grouping of contacts for shared stewardship preferences and mailings.',
  });

  const householdFields = [
    { name: 'envelopeName', label: 'Envelope Name', type: 'TEXT' },
    { name: 'salutationFormal', label: 'Salutation (Formal)', type: 'TEXT' },
    { name: 'salutationInformal', label: 'Salutation (Informal)', type: 'TEXT' },
    { name: 'mailingAddress', label: 'Mailing Address', type: 'ADDRESS', isNullable: true },
    { name: 'lifetimeGiftAmount', label: 'Lifetime Gift Amount', type: 'CURRENCY' },
    { name: 'lifetimeGiftCount', label: 'Lifetime Gift Count', type: 'NUMBER' },
    { name: 'firstGiftDate', label: 'First Gift Date', type: 'DATE' },
    { name: 'lastGiftDate', label: 'Last Gift Date', type: 'DATE' },
    { name: 'yearToDateGiftAmount', label: 'Year-To-Date Gift Amount', type: 'CURRENCY' },
    { name: 'yearToDateGiftCount', label: 'Year-To-Date Gift Count', type: 'NUMBER' },
    { name: 'lastGiftMemberName', label: 'Last Gift Member Name', type: 'TEXT' },
  ];

  for (const field of householdFields) {
    await createField({
      objectMetadataId: householdObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
      ...(field.isNullable === true ? { isNullable: true } : {}),
    });
  }

  console.log('--- Setting up Gift Batch Object ---');
  const giftBatchObjectId = await ensureObject({
    nameSingular: 'giftBatch',
    namePlural: 'giftBatches',
    labelSingular: 'Gift Batch',
    labelPlural: 'Gift Batches',
    icon: 'IconInbox',
    description:
      'Represents an admin-defined batch of gifts for review, bulk actions, and processing.',
  });

  const giftBatchFields = [
    { name: 'source', label: 'Source', type: 'TEXT' },
    { name: 'status', label: 'Status', type: 'TEXT' },
    { name: 'trustPosture', label: 'Trust Posture', type: 'TEXT' },
    { name: 'expectedCount', label: 'Expected Count', type: 'NUMBER' },
    { name: 'expectedAmount', label: 'Expected Amount', type: 'CURRENCY' },
    { name: 'totalCount', label: 'Total Count', type: 'NUMBER' },
    { name: 'processedCount', label: 'Processed Count', type: 'NUMBER' },
    { name: 'totalAmount', label: 'Total Amount', type: 'CURRENCY' },
    { name: 'processedAmount', label: 'Processed Amount', type: 'CURRENCY' },
    { name: 'notes', label: 'Notes', type: 'TEXT' },
  ];

  for (const field of giftBatchFields) {
    await createField({
      objectMetadataId: giftBatchObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Setting up Gift Staging Object ---');
  const giftStagingObjectId = await ensureObject({
    nameSingular: 'giftStaging',
    namePlural: 'giftStagings',
    labelSingular: 'Gift Staging',
    labelPlural: 'Gift Stagings',
    icon: 'IconInbox',
    description: 'Temporary staging record for gifts prior to processing.',
  });

  const giftStagingFields = [
    { name: 'source', label: 'Source', type: 'TEXT' },
    { name: 'intakeSource', label: 'Intake Source', type: 'TEXT' },
    { name: 'sourceFingerprint', label: 'Source Fingerprint', type: 'TEXT' },
    { name: 'externalId', label: 'External ID', type: 'TEXT' },
    { name: 'amount', label: 'Amount', type: 'CURRENCY' },
    { name: 'feeAmount', label: 'Fee Amount', type: 'CURRENCY' },
    { name: 'paymentMethod', label: 'Payment Method', type: 'TEXT' },
    {
      name: 'giftDate',
      label: 'Gift Date',
      type: 'DATE',
      description:
        'Date the donor made the gift (not record entry, bank settlement, or payout date). For recurring gifts, this is the installment date.',
    },
    { name: 'expectedAt', label: 'Expected At', type: 'DATE' },
    { name: 'validationStatus', label: 'Validation Status', type: 'TEXT' },
    { name: 'dedupeStatus', label: 'Dedupe Status', type: 'TEXT' },
    { name: 'processingStatus', label: 'Processing Status', type: 'TEXT' },
    { name: 'autoProcess', label: 'Auto Process', type: 'BOOLEAN' },
    { name: 'giftAidRequested', label: 'Gift Aid Requested', type: 'BOOLEAN' },
    {
      name: 'giftAidDeclarationCaptured',
      label: 'Gift Aid Declaration Captured',
      type: 'BOOLEAN',
    },
    {
      name: 'giftAidDeclarationDate',
      label: 'Gift Aid Declaration Date',
      type: 'DATE',
    },
    { name: 'giftAidCoverageScope', label: 'Gift Aid Coverage Scope', type: 'TEXT' },
    {
      name: 'giftAidDeclarationSource',
      label: 'Gift Aid Declaration Source',
      type: 'TEXT',
    },
    { name: 'giftAidTextVersion', label: 'Gift Aid Text Version', type: 'TEXT' },
    { name: 'provider', label: 'Provider', type: 'TEXT' },
    { name: 'providerPaymentId', label: 'Provider Payment ID', type: 'TEXT' },
    { name: 'providerContext', label: 'Provider Context', type: 'RAW_JSON' },
    { name: 'donorFirstName', label: 'Donor First Name', type: 'TEXT' },
    { name: 'donorLastName', label: 'Donor Last Name', type: 'TEXT' },
    { name: 'donorEmail', label: 'Donor Email', type: 'TEXT' },
    { name: 'donorAddress', label: 'Donor Address', type: 'ADDRESS' },
    { name: 'organizationName', label: 'Organization Name', type: 'TEXT' },
    { name: 'notes', label: 'Notes', type: 'TEXT' },
    { name: 'errorDetail', label: 'Error Detail', type: 'TEXT' },
    { name: 'processingDiagnostics', label: 'Processing Diagnostics', type: 'RAW_JSON' },
    { name: 'rawPayload', label: 'Raw Payload', type: 'RAW_JSON' },
    { name: 'giftIntent', label: 'Gift Intent', type: 'TEXT' },
    { name: 'isInKind', label: 'Is In-Kind', type: 'BOOLEAN' },
    { name: 'inKindDescription', label: 'In-Kind Description', type: 'TEXT' },
    { name: 'estimatedValue', label: 'Estimated Value', type: 'NUMBER' },
  ];

  for (const field of giftStagingFields) {
    await createField({
      objectMetadataId: giftStagingObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Setting up Gift Aid Declaration Object ---');
  const giftAidDeclarationObjectId = await ensureObject({
    nameSingular: 'giftAidDeclaration',
    namePlural: 'giftAidDeclarations',
    labelSingular: 'Gift Aid Declaration',
    labelPlural: 'Gift Aid Declarations',
    icon: 'IconGift',
    description:
      'Represents a donor-level Gift Aid declaration and its operational history.',
  });

  const giftAidDeclarationFields = [
    { name: 'status', label: 'Status', type: 'TEXT' },
    { name: 'statusReason', label: 'Status Reason', type: 'TEXT' },
    { name: 'declarationDate', label: 'Declaration Date', type: 'DATE' },
    { name: 'coverageScope', label: 'Coverage Scope', type: 'TEXT' },
    { name: 'source', label: 'Source', type: 'TEXT' },
    { name: 'textVersion', label: 'Text Version', type: 'TEXT' },
    { name: 'revokedAt', label: 'Revoked At', type: 'DATE_TIME' },
    { name: 'notes', label: 'Notes', type: 'TEXT' },
  ];

  for (const field of giftAidDeclarationFields) {
    await createField({
      objectMetadataId: giftAidDeclarationObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Setting up Gift Aid Claim Batch Object ---');
  const giftAidClaimBatchObjectId = await ensureObject({
    nameSingular: 'giftAidClaimBatch',
    namePlural: 'giftAidClaimBatches',
    labelSingular: 'Gift Aid Claim Batch',
    labelPlural: 'Gift Aid Claim Batches',
    icon: 'IconInbox',
    description:
      'Represents the current draft Gift Aid claim and historical submitted claim batches.',
  });

  const giftAidClaimBatchFields = [
    { name: 'status', label: 'Status', type: 'TEXT' },
    { name: 'periodLabel', label: 'Period Label', type: 'TEXT' },
    { name: 'submittedAt', label: 'Submitted At', type: 'DATE_TIME' },
    { name: 'giftCount', label: 'Gift Count', type: 'NUMBER' },
    { name: 'totalAmount', label: 'Total Amount', type: 'CURRENCY' },
    {
      name: 'hasBlockingIssues',
      label: 'Has Blocking Issues',
      type: 'BOOLEAN',
    },
    {
      name: 'blockingIssueCount',
      label: 'Blocking Issue Count',
      type: 'NUMBER',
    },
    { name: 'notes', label: 'Notes', type: 'TEXT' },
  ];

  for (const field of giftAidClaimBatchFields) {
    await createField({
      objectMetadataId: giftAidClaimBatchObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Setting up Gift Payout Object ---');
  const giftPayoutObjectId = await ensureObject({
    nameSingular: 'giftPayout',
    namePlural: 'giftPayouts',
    labelSingular: 'Gift Payout',
    labelPlural: 'Gift Payouts',
    icon: 'IconReceipt2',
    description:
      'Represents a processor payout or bank deposit that groups multiple gifts for reconciliation.',
  });

  const giftPayoutFields = [
    { name: 'sourceSystem', label: 'Source System', type: 'TEXT' },
    { name: 'payoutReference', label: 'Payout Reference', type: 'TEXT' },
    { name: 'depositDate', label: 'Deposit Date', type: 'DATE' },
    { name: 'depositGrossAmount', label: 'Deposit Gross Amount', type: 'CURRENCY' },
    { name: 'depositFeeAmount', label: 'Deposit Fee Amount', type: 'CURRENCY' },
    { name: 'depositNetAmount', label: 'Deposit Net Amount', type: 'CURRENCY' },
    { name: 'expectedItemCount', label: 'Expected Item Count', type: 'NUMBER' },
    { name: 'status', label: 'Status', type: 'TEXT' },
    { name: 'varianceAmount', label: 'Variance Amount', type: 'CURRENCY' },
    { name: 'varianceReason', label: 'Variance Reason', type: 'TEXT' },
    { name: 'note', label: 'Note', type: 'TEXT' },
    { name: 'confirmedAt', label: 'Confirmed At', type: 'DATE_TIME' },
    { name: 'matchedGrossAmount', label: 'Matched Gross Amount', type: 'CURRENCY' },
    { name: 'matchedFeeAmount', label: 'Matched Fee Amount', type: 'CURRENCY' },
    { name: 'matchedGiftCount', label: 'Matched Gift Count', type: 'NUMBER' },
    { name: 'pendingStagingCount', label: 'Pending Staging Count', type: 'NUMBER' },
  ];

  for (const field of giftPayoutFields) {
    await createField({
      objectMetadataId: giftPayoutObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Setting up Recurring Agreement Object ---');
  const recurringAgreementObjectId = await ensureObject({
    nameSingular: 'recurringAgreement',
    namePlural: 'recurringAgreements',
    labelSingular: 'Recurring Agreement',
    labelPlural: 'Recurring Agreements',
    icon: 'IconRepeat',
    description: 'Represents a donor’s recurring commitment (amount, cadence, defaults, provider linkage).',
  });

  const recurringAgreementFields = [
    { name: 'status', label: 'Status', type: 'TEXT' },
    { name: 'cadence', label: 'Cadence', type: 'TEXT' },
    { name: 'intervalCount', label: 'Interval Count', type: 'NUMBER' },
    { name: 'amount', label: 'Amount', type: 'CURRENCY' },
    { name: 'startDate', label: 'Start Date', type: 'DATE' },
    { name: 'endDate', label: 'End Date', type: 'DATE' },
    { name: 'nextExpectedAt', label: 'Next Expected At', type: 'DATE' },
    { name: 'autoProcessEnabled', label: 'Auto Process Enabled', type: 'BOOLEAN' },
    { name: 'defaultAppealId', label: 'Default Appeal ID', type: 'TEXT' },
    { name: 'defaultFundId', label: 'Default Fund ID', type: 'TEXT' },
    { name: 'defaultSoftCreditJson', label: 'Default Soft Credit JSON', type: 'RAW_JSON' },
    { name: 'giftAidDeclarationId', label: 'Gift Aid Declaration ID', type: 'TEXT' },
    { name: 'provider', label: 'Provider', type: 'TEXT' },
    { name: 'providerAgreementId', label: 'Provider Agreement ID', type: 'TEXT' },
    { name: 'providerPaymentMethodId', label: 'Provider Payment Method ID', type: 'TEXT' },
    { name: 'mandateReference', label: 'Mandate Reference', type: 'TEXT' },
    { name: 'providerContext', label: 'Provider Context', type: 'RAW_JSON' },
    { name: 'source', label: 'Source', type: 'TEXT' },
    { name: 'canceledAt', label: 'Canceled At', type: 'DATE_TIME' },
    { name: 'completedAt', label: 'Completed At', type: 'DATE_TIME' },
    { name: 'statusUpdatedAt', label: 'Status Updated At', type: 'DATE_TIME' },
    { name: 'totalReceivedAmount', label: 'Total Received Amount', type: 'CURRENCY' },
    { name: 'paidInstallmentCount', label: 'Paid Installment Count', type: 'NUMBER' },
    { name: 'lastPaidAt', label: 'Last Paid At', type: 'DATE' },
    { name: 'annualReceiptStatus', label: 'Annual Receipt Status', type: 'TEXT' },
    { name: 'annualReceiptSentAt', label: 'Annual Receipt Sent At', type: 'DATE_TIME' },
    { name: 'annualReceiptPeriod', label: 'Annual Receipt Period', type: 'TEXT' },
    { name: 'annualReceiptPolicy', label: 'Annual Receipt Policy', type: 'TEXT' },
  ];

  for (const field of recurringAgreementFields) {
    await createField({
      objectMetadataId: recurringAgreementObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Setting up Solicitation Snapshot Object ---');
  const solicitationSnapshotObjectId = await ensureObject({
    nameSingular: 'solicitationSnapshot',
    namePlural: 'solicitationSnapshots',
    labelSingular: 'Solicitation Snapshot',
    labelPlural: 'Solicitation Snapshots',
    icon: 'IconListNumbers',
    description:
      'Snapshot logging how many constituents were solicited for an appeal at a point in time.',
  });

  const solicitationSnapshotFields = [
    { name: 'countSolicited', label: 'Count Solicited', type: 'NUMBER' },
    { name: 'source', label: 'Source', type: 'TEXT' },
    { name: 'capturedAt', label: 'Captured At', type: 'DATE_TIME' },
    { name: 'notes', label: 'Notes', type: 'TEXT' },
  ];

  for (const field of solicitationSnapshotFields) {
    await createField({
      objectMetadataId: solicitationSnapshotObjectId,
      name: field.name,
      label: field.label,
      type: field.type,
    });
  }

  console.log('--- Linking Objects (GraphQL Metadata API) ---');
  console.log(
    'NOTE: GraphQL helper provisions relation fields for core fundraising links.',
  );
  await ensureRelationField({
    name: 'defaultFund',
    label: 'Default Fund',
    objectMetadataId: appealObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: fundObjectId,
      targetFieldLabel: 'Appeals',
      targetFieldIcon: 'IconSpeakerphone',
    },
  });

  await ensureRelationField({
    name: 'giftPayout',
    label: 'Gift Payout',
    objectMetadataId: giftObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: giftPayoutObjectId,
      targetFieldLabel: 'Gifts',
      targetFieldIcon: 'IconReceipt2',
    },
  });

  await ensureRelationField({
    name: 'donor',
    label: 'Donor',
    objectMetadataId: giftObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: personObjectId,
      targetFieldLabel: 'Gifts',
      targetFieldIcon: 'IconGift',
    },
  });

  await ensureRelationField({
    name: 'company',
    label: 'Company',
    objectMetadataId: giftObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: companyObjectId,
      targetFieldLabel: 'Gifts',
      targetFieldIcon: 'IconGift',
    },
  });

  await ensureRelationField({
    name: 'opportunity',
    label: 'Opportunity',
    objectMetadataId: giftObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: opportunityObjectId,
      targetFieldLabel: 'Gifts',
      targetFieldIcon: 'IconGift',
    },
  });

  await ensureRelationField({
    name: 'fund',
    label: 'Fund',
    objectMetadataId: giftObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: fundObjectId,
      targetFieldLabel: 'Gifts',
      targetFieldIcon: 'IconGift',
    },
  });

  await ensureRelationField({
    name: 'appeal',
    label: 'Appeal',
    objectMetadataId: giftObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: appealObjectId,
      targetFieldLabel: 'Gifts',
      targetFieldIcon: 'IconGift',
    },
  });

  await ensureRelationField({
    name: 'recurringAgreement',
    label: 'Recurring Agreement',
    objectMetadataId: giftObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: recurringAgreementObjectId,
      targetFieldLabel: 'Gifts',
      targetFieldIcon: 'IconGift',
    },
  });

  await ensureRelationField({
    name: 'giftAidDeclaration',
    label: 'Gift Aid Declaration',
    objectMetadataId: giftObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: giftAidDeclarationObjectId,
      targetFieldLabel: 'Gifts',
      targetFieldIcon: 'IconGift',
    },
  });

  await ensureRelationField({
    name: 'giftAidClaimBatch',
    label: 'Gift Aid Claim Batch',
    objectMetadataId: giftObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: giftAidClaimBatchObjectId,
      targetFieldLabel: 'Gifts',
      targetFieldIcon: 'IconGift',
    },
  });

  await ensureRelationField({
    name: 'giftPayout',
    label: 'Gift Payout',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: giftPayoutObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconReceipt2',
    },
  });

  await ensureRelationField({
    name: 'giftBatch',
    label: 'Gift Batch',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: giftBatchObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconInbox',
    },
  });

  await ensureRelationField({
    name: 'donor',
    label: 'Donor',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: personObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconInbox',
    },
  });

  await ensureRelationField({
    name: 'company',
    label: 'Company',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: companyObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconInbox',
    },
  });

  await ensureRelationField({
    name: 'opportunity',
    label: 'Opportunity',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: opportunityObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconInbox',
    },
  });

  await ensureRelationField({
    name: 'fund',
    label: 'Fund',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: fundObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconInbox',
    },
  });

  await ensureRelationField({
    name: 'appeal',
    label: 'Appeal',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: appealObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconInbox',
    },
  });

  await ensureRelationField({
    name: 'recurringAgreement',
    label: 'Recurring Agreement',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: recurringAgreementObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconInbox',
    },
  });

  await ensureRelationField({
    name: 'gift',
    label: 'Gift',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: giftObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconInbox',
    },
  });

  await ensureRelationField({
    name: 'giftAidDeclaration',
    label: 'Gift Aid Declaration',
    objectMetadataId: giftStagingObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: giftAidDeclarationObjectId,
      targetFieldLabel: 'Gift Staging Rows',
      targetFieldIcon: 'IconInbox',
    },
  });

  await ensureRelationField({
    name: 'donor',
    label: 'Donor',
    objectMetadataId: recurringAgreementObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: personObjectId,
      targetFieldLabel: 'Recurring Agreements',
      targetFieldIcon: 'IconRepeat',
    },
  });

  await ensureRelationField({
    name: 'person',
    label: 'Person',
    objectMetadataId: giftAidDeclarationObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: personObjectId,
      targetFieldLabel: 'Gift Aid Declarations',
      targetFieldIcon: 'IconGift',
    },
  });

  await ensureRelationField({
    name: 'appeal',
    label: 'Appeal',
    objectMetadataId: solicitationSnapshotObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: appealObjectId,
      targetFieldLabel: 'Solicitation Snapshots',
      targetFieldIcon: 'IconListNumbers',
    },
  });

  await ensureRelationField({
    name: 'primaryContact',
    label: 'Primary Contact',
    objectMetadataId: householdObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: personObjectId,
      targetFieldLabel: 'Primary Households',
      targetFieldIcon: 'IconUsersGroup',
    },
  });

  await ensureRelationField({
    name: 'household',
    label: 'Household',
    objectMetadataId: personObjectId,
    relationCreationPayload: {
      type: 'MANY_TO_ONE',
      targetObjectMetadataId: householdObjectId,
      targetFieldLabel: 'Members',
      targetFieldIcon: 'IconUser',
    },
  });

  console.log(
    '✅ Relation fields provisioned via GraphQL metadata endpoint.',
  );

  console.log('✅ Twenty CRM custom objects and fields setup complete (relations partially automated).');
}

main().catch(error => {
  console.error('\nScript failed:', error.message);
  process.exit(1);
});
