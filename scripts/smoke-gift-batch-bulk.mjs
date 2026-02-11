#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readTokenFromDotenv() {
  const candidates = [
    path.resolve(__dirname, '../.env'),
    path.resolve(__dirname, '../../../.env'),
  ];

  for (const candidate of candidates) {
    try {
      const content = fs.readFileSync(candidate, 'utf8');
      const lines = content.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) {
          continue;
        }
        if (!trimmed.startsWith('TWENTY_API_KEY=')) {
          continue;
        }
        const rawValue = trimmed.slice('TWENTY_API_KEY='.length).trim();
        if (!rawValue) {
          continue;
        }
        const unwrapped = rawValue.replace(/^['"]|['"]$/g, '').trim();
        if (unwrapped.length > 0) {
          return unwrapped;
        }
      }
    } catch {
      // optional file, ignore
    }
  }

  return undefined;
}

const gatewayBaseCandidates = [
  process.env.GATEWAY_BASE,
  process.env.SMOKE_GIFTS_BASE,
  'http://localhost:4000',
]
  .filter(Boolean)
  .map((base) => base.replace(/\/+$/, ''));

let resolvedGatewayBase;

const authToken =
  process.env.SMOKE_AUTH_TOKEN ||
  process.env.TWENTY_API_KEY ||
  readTokenFromDotenv();
const requestTimeoutMs =
  Number.parseInt(process.env.SMOKE_TIMEOUT_MS || '', 10) || 20_000;
const pollIntervalMs =
  Number.parseInt(process.env.SMOKE_POLL_INTERVAL_MS || '', 10) || 1_000;
const pollTimeoutMs =
  Number.parseInt(process.env.SMOKE_POLL_TIMEOUT_MS || '', 10) || 180_000;
const defaultRows = Number.parseInt(process.env.SMOKE_BULK_ROWS || '', 10) || 12;
const scenarioDelayMs =
  Number.parseInt(process.env.SMOKE_SCENARIO_DELAY_MS || '', 10) || 0;

const SCENARIOS = new Set([
  'happy-path',
  'mixed-routing',
  'row-fallback-error',
]);

const args = process.argv.slice(2);
const rowsArg = args.find((arg) => arg.startsWith('--rows='));
const rows =
  rowsArg && Number.isFinite(Number.parseInt(rowsArg.split('=')[1], 10))
    ? Math.max(1, Math.min(Number.parseInt(rowsArg.split('=')[1], 10), 50))
    : defaultRows;

const keepBatch = args.includes('--keep-batch');
const scenarioArg = args.find((arg) => arg.startsWith('--scenario='));
const requestedScenarios = parseRequestedScenarios(
  scenarioArg?.split('=')[1] ?? 'happy-path',
);

function parseRequestedScenarios(rawValue) {
  const raw = typeof rawValue === 'string' ? rawValue.trim() : '';
  if (!raw || raw === 'all') {
    return ['happy-path', 'mixed-routing', 'row-fallback-error'];
  }

  const values = raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  if (values.length === 0) {
    return ['happy-path'];
  }

  for (const value of values) {
    if (!SCENARIOS.has(value)) {
      throw new Error(
        `Unknown scenario "${value}". Valid scenarios: ${[
          ...SCENARIOS,
        ].join(', ')}`,
      );
    }
  }

  return values;
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(error) {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message ?? '';
  return (
    message.includes('HTTP 503 Service Unavailable') ||
    message.includes('HTTP 429') ||
    message.includes('rate limited')
  );
}

async function withRateLimitRetry(label, operation, maxAttempts = 5) {
  let attempt = 0;
  for (;;) {
    attempt += 1;
    try {
      return await operation();
    } catch (error) {
      if (!isRateLimitError(error) || attempt >= maxAttempts) {
        throw error;
      }
      const delayMs = Math.min(5_000, attempt * 500);
      console.log(
        `Retrying ${label} after rate limit (attempt ${attempt}/${maxAttempts}, delay ${delayMs}ms)...`,
      );
      await sleep(delayMs);
    }
  }
}

async function httpJson(method, path, body) {
  const basesToTry = resolvedGatewayBase
    ? [resolvedGatewayBase]
    : gatewayBaseCandidates.length > 0
      ? gatewayBaseCandidates
      : ['http://localhost:4000'];

  let lastError;

  for (const base of basesToTry) {
    const finalBase = base.replace(/\/+$/, '');
    const ensuredPath = path.startsWith('/') ? path : `/${path}`;
    const prefixedPath = `/api/fundraising${ensuredPath}`;
    const url = `${finalBase}${prefixedPath}`;

    const headers = {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    };

    const init = {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    };

    let response;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
      try {
        response = await fetch(url, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(timeout);
      }
    } catch (error) {
      lastError = error;
      if (resolvedGatewayBase === base) {
        resolvedGatewayBase = undefined;
      }
      continue;
    }

    const text = await response.text();
    const parsed = text ? safeParseJson(text) : undefined;

    if (!response.ok) {
      const details = {
        method,
        url,
        status: response.status,
        statusText: response.statusText,
        body,
        response: parsed ?? text,
      };
      throw new Error(`HTTP ${response.status} ${response.statusText}: ${JSON.stringify(details)}`);
    }

    if (resolvedGatewayBase !== base) {
      resolvedGatewayBase = base;
      console.log(`Using fundraising gateway at ${base}`);
    }

    return parsed;
  }

  throw lastError ?? new Error('Unable to reach fundraising gateway');
}

function safeParseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

async function pollRun(path, runId, label) {
  const startedAt = Date.now();
  for (;;) {
    const snapshot = await httpJson('GET', path);
    const status = snapshot?.status;
    if (
      status === 'completed' ||
      status === 'completed_with_errors' ||
      status === 'failed'
    ) {
      console.log(`${label} run ${runId} finished with status=${status}`);
      return snapshot;
    }

    if (Date.now() - startedAt > pollTimeoutMs) {
      throw new Error(`${label} run ${runId} timed out after ${pollTimeoutMs}ms`);
    }
    await sleep(pollIntervalMs);
  }
}

async function createGiftBatch(name) {
  const response = await httpJson('POST', '/gift-batches', {
    name,
    source: 'csv_import',
    status: 'open',
    notes: 'Bulk smoke batch',
  });
  const batchId = response?.data?.createGiftBatch?.id;
  assert(batchId, 'createGiftBatch did not return id');
  return batchId;
}

async function createGiftStagingRow(batchId, index, uniqueSuffix) {
  const amountMajor = 10 + index;
  const amountMicros = amountMajor * 1_000_000;
  const response = await httpJson('POST', '/gift-staging', {
    amount: { amountMicros, currencyCode: 'GBP' },
    donorFirstName: `Bulk${index}`,
    donorLastName: `Smoke${uniqueSuffix}`,
    donorEmail: `bulk.smoke.${uniqueSuffix}.${index}@example.org`,
    giftDate: new Date().toISOString().slice(0, 10),
    intakeSource: 'csv_import',
    sourceFingerprint: `bulk-smoke-${uniqueSuffix}-${index}`,
    giftBatchId: batchId,
    autoProcess: false,
  });

  const stagingId = response?.data?.giftStaging?.id;
  assert(stagingId, `gift staging create missing id for row ${index}`);
  return stagingId;
}

async function markRowsReady(stagingIds) {
  for (const stagingId of stagingIds) {
    await withRateLimitRetry(`markRowsReady:${stagingId}`, async () =>
      httpJson('PATCH', `/gift-staging/${encodeURIComponent(stagingId)}/status`, {
        processingStatus: 'ready_for_process',
        validationStatus: 'passed',
        dedupeStatus: 'passed',
      }),
    );
  }
}

async function updateStagingRow(stagingId, body) {
  await withRateLimitRetry(`updateStagingRow:${stagingId}`, async () =>
    httpJson('PATCH', `/gift-staging/${encodeURIComponent(stagingId)}`, body),
  );
}

async function updateStagingStatus(stagingId, body) {
  await withRateLimitRetry(`updateStagingStatus:${stagingId}`, async () =>
    httpJson(
      'PATCH',
      `/gift-staging/${encodeURIComponent(stagingId)}/status`,
      body,
    ),
  );
}

async function startAndWaitDonorMatch(batchId, expectedRows) {
  const donorMatchStart = await httpJson(
    'POST',
    `/gift-batches/${encodeURIComponent(batchId)}/donor-match`,
    {},
  );
  const donorMatchRunId = donorMatchStart?.runId;
  assert(donorMatchRunId, 'donor-match start response missing runId');
  console.log(`Started donor-match run ${donorMatchRunId}`);

  const donorMatchFinal = await pollRun(
    `/gift-batches/${encodeURIComponent(batchId)}/donor-match/${encodeURIComponent(donorMatchRunId)}`,
    donorMatchRunId,
    'donor-match',
  );
  assert(
    donorMatchFinal?.status === 'completed' ||
      donorMatchFinal?.status === 'completed_with_errors',
    'donor-match did not complete successfully',
  );
  assert(
    donorMatchFinal?.progress?.attempted === expectedRows,
    `expected donor-match attempted=${expectedRows}, got ${donorMatchFinal?.progress?.attempted}`,
  );
  return donorMatchFinal;
}

async function createDonorsForRows(
  batchId,
  stagingIds,
  expectedMinCreated,
  options = {},
) {
  const allowErrors = options.allowErrors === true;
  const retryErroredRows = options.retryErroredRows !== false;

  if (!Array.isArray(stagingIds) || stagingIds.length === 0) {
    return {
      attempted: 0,
      created: 0,
      skipped: 0,
      errors: 0,
    };
  }

  const start = await httpJson(
    'POST',
    `/gift-batches/${encodeURIComponent(batchId)}/donor-match/create-donors/run`,
    { stagingIds },
  );
  const runId = start?.runId;
  assert(runId, 'create-donors run start response missing runId');
  console.log(`Started create-donors run ${runId}`);

  const final = await pollRun(
    `/gift-batches/${encodeURIComponent(batchId)}/donor-match/create-donors/run/${encodeURIComponent(runId)}`,
    runId,
    'create-donors',
  );
  assert(
    final?.status === 'completed' || final?.status === 'completed_with_errors',
    `create-donors did not complete successfully (status=${final?.status})`,
  );

  let created = final?.progress?.created ?? 0;
  let attempted = final?.progress?.attempted ?? 0;
  let errors = final?.progress?.errors ?? 0;
  const combinedOutcomes = Array.isArray(final?.outcomes)
    ? [...final.outcomes]
    : [];

  if (retryErroredRows) {
    const retryIds = combinedOutcomes
      .filter(
        (outcome) =>
          outcome &&
          typeof outcome === 'object' &&
          outcome.status === 'error' &&
          typeof outcome.stagingId === 'string',
      )
      .map((outcome) => outcome.stagingId);

    if (retryIds.length > 0) {
      console.log(
        `Retrying create-donors for ${retryIds.length} errored row(s)...`,
      );
      const retryStart = await httpJson(
        'POST',
        `/gift-batches/${encodeURIComponent(batchId)}/donor-match/create-donors/run`,
        { stagingIds: retryIds },
      );
      const retryRunId = retryStart?.runId;
      assert(retryRunId, 'retry create-donors run start response missing runId');
      console.log(`Started retry create-donors run ${retryRunId}`);

      const retryFinal = await pollRun(
        `/gift-batches/${encodeURIComponent(batchId)}/donor-match/create-donors/run/${encodeURIComponent(retryRunId)}`,
        retryRunId,
        'create-donors-retry',
      );

      created += retryFinal?.progress?.created ?? 0;
      attempted += retryFinal?.progress?.attempted ?? 0;
      errors = retryFinal?.progress?.errors ?? 0;
      if (Array.isArray(retryFinal?.outcomes)) {
        combinedOutcomes.push(...retryFinal.outcomes);
      }
    }
  }

  assert(
    attempted >= stagingIds.length,
    `expected create-donors attempted>=${stagingIds.length}, got ${attempted}`,
  );
  assert(
    created >= expectedMinCreated,
    `expected create-donors to create >=${expectedMinCreated}, got ${created}`,
  );
  if (!allowErrors) {
    assert(errors === 0, `expected create-donors errors=0, got ${errors}`);
  }

  return {
    ...final,
    attempted,
    created,
    errors,
    outcomes: combinedOutcomes,
  };
}

async function startAndWaitProcess(batchId) {
  const processStart = await httpJson(
    'POST',
    `/gift-batches/${encodeURIComponent(batchId)}/process`,
    {},
  );
  const processRunId = processStart?.runId;
  assert(processRunId, 'process run start response missing runId');
  console.log(`Started process run ${processRunId}`);

  return pollRun(
    `/gift-batches/${encodeURIComponent(batchId)}/process/${encodeURIComponent(processRunId)}`,
    processRunId,
    'process',
  );
}

async function listBatchRows(batchId) {
  const rows = [];
  let cursor;

  for (;;) {
    const params = new URLSearchParams({ giftBatchId: batchId, limit: '100' });
    if (cursor) {
      params.set('cursor', cursor);
    }
    const page = await withRateLimitRetry(
      `listBatchRows:${batchId}${cursor ? `:${cursor}` : ''}`,
      () => httpJson('GET', `/gift-staging?${params.toString()}`),
    );
    for (const row of page?.data ?? []) {
      rows.push(row);
    }
    const next = page?.meta?.nextCursor;
    if (!next) {
      break;
    }
    cursor = next;
  }

  return rows;
}

async function seedBatch(rowsCount, scenarioLabel, uniqueSuffix) {
  const batchId = await createGiftBatch(
    `${scenarioLabel} ${uniqueSuffix}`,
  );
  console.log(`Created batch ${batchId}`);

  const stagingIds = [];
  for (let index = 1; index <= rowsCount; index += 1) {
    const stagingId = await createGiftStagingRow(batchId, index, uniqueSuffix);
    stagingIds.push(stagingId);
  }
  console.log(`Created ${stagingIds.length} staging rows`);
  return { batchId, stagingIds };
}

async function runHappyPathScenario(rowsCount, uniqueSuffix) {
  const { batchId, stagingIds } = await seedBatch(
    rowsCount,
    'Bulk Smoke Happy Path',
    uniqueSuffix,
  );

  const donorMatchFinal = await startAndWaitDonorMatch(batchId, rowsCount);
  const createDonorsResponse = await createDonorsForRows(
    batchId,
    stagingIds,
    rowsCount,
  );
  console.log(`Created donors for ${createDonorsResponse.created} staging rows`);

  await markRowsReady(stagingIds);
  console.log('Marked staging rows ready_for_process');

  const processFinal = await startAndWaitProcess(batchId);
  assert(
    processFinal?.status === 'completed',
    `expected process status completed, got ${processFinal?.status}`,
  );
  assert(
    processFinal?.progress?.processed === rowsCount,
    `expected process processed=${rowsCount}, got ${processFinal?.progress?.processed}`,
  );
  assert(
    processFinal?.progress?.errors === 0,
    `expected process errors=0, got ${processFinal?.progress?.errors}`,
  );

  const batchRows = await listBatchRows(batchId);
  const processedRows = batchRows.filter(
    (row) => row?.processingStatus === 'processed',
  ).length;
  assert(
    processedRows === rowsCount,
    `expected ${rowsCount} processed staging rows, got ${processedRows}`,
  );

  return {
    scenario: 'happy-path',
    batchId,
    rows: rowsCount,
    donorMatchStatus: donorMatchFinal.status,
    processStatus: processFinal.status,
    processProgress: processFinal.progress,
    execution: processFinal.execution,
    preflight: processFinal.preflight,
  };
}

async function runMixedRoutingScenario(rowsCount, uniqueSuffix) {
  const { batchId, stagingIds } = await seedBatch(
    rowsCount,
    'Bulk Smoke Mixed Routing',
    uniqueSuffix,
  );

  const rowFallbackStagingId = stagingIds[0];
  assert(rowFallbackStagingId, 'mixed-routing requires at least one staging row');

  const donorMatchFinal = await startAndWaitDonorMatch(batchId, rowsCount);
  const batchPathStagingIds = stagingIds.slice(1);
  const expectedMinCreated = Math.max(0, batchPathStagingIds.length - 1);
  const createDonorsResponse = await createDonorsForRows(
    batchId,
    batchPathStagingIds,
    expectedMinCreated,
    { allowErrors: true },
  );
  console.log(
    `Created donors for ${createDonorsResponse.created} staging rows; left ${rowFallbackStagingId} unresolved for row fallback`,
  );

  await markRowsReady(stagingIds);
  console.log('Marked staging rows ready_for_process');

  const processFinal = await startAndWaitProcess(batchId);
  assert(
    processFinal?.status === 'completed',
    `expected mixed-routing process status completed, got ${processFinal?.status}`,
  );
  assert(
    processFinal?.progress?.processed === rowsCount,
    `expected mixed-routing processed=${rowsCount}, got ${processFinal?.progress?.processed}`,
  );
  assert(
    processFinal?.progress?.errors === 0,
    `expected mixed-routing errors=0, got ${processFinal?.progress?.errors}`,
  );
  const rowFallbackProcessed = processFinal?.execution?.rowFallbackProcessed ?? 0;
  assert(
    rowFallbackProcessed >= 1,
    `expected mixed-routing rowFallbackProcessed>=1, got ${rowFallbackProcessed}`,
  );

  const batchRows = await listBatchRows(batchId);
  const processedRows = batchRows.filter(
    (row) => row?.processingStatus === 'processed',
  ).length;
  assert(
    processedRows === rowsCount,
    `expected ${rowsCount} processed staging rows, got ${processedRows}`,
  );

  return {
    scenario: 'mixed-routing',
    batchId,
    rows: rowsCount,
    rowFallbackStagingId,
    donorMatchStatus: donorMatchFinal.status,
    processStatus: processFinal.status,
    processProgress: processFinal.progress,
    execution: processFinal.execution,
    preflight: processFinal.preflight,
  };
}

async function runRowFallbackErrorScenario(rowsCount, uniqueSuffix) {
  const { batchId, stagingIds } = await seedBatch(
    rowsCount,
    'Bulk Smoke Row Fallback Error',
    uniqueSuffix,
  );

  const errorRowStagingId = stagingIds[0];
  assert(errorRowStagingId, 'row-fallback-error requires at least one staging row');

  const donorMatchFinal = await startAndWaitDonorMatch(batchId, rowsCount);
  const batchPathStagingIds = stagingIds.slice(1);
  const expectedMinCreated = Math.max(0, batchPathStagingIds.length - 1);
  const createDonorsResponse = await createDonorsForRows(
    batchId,
    batchPathStagingIds,
    expectedMinCreated,
    { allowErrors: true },
  );
  console.log(
    `Created donors for ${createDonorsResponse.created} staging rows; leaving ${errorRowStagingId} unresolved`,
  );

  // Force a deterministic row-path failure for the unresolved row.
  await updateStagingStatus(errorRowStagingId, { rawPayload: '{}' });
  await updateStagingRow(errorRowStagingId, {
    donorId: null,
    companyId: null,
    donorFirstName: null,
    donorLastName: null,
    donorEmail: null,
    organizationName: null,
  });

  await markRowsReady(stagingIds);
  console.log('Marked staging rows ready_for_process');

  const processFinal = await startAndWaitProcess(batchId);
  assert(
    processFinal?.status === 'completed_with_errors',
    `expected row-fallback-error status completed_with_errors, got ${processFinal?.status}`,
  );
  assert(
    (processFinal?.progress?.errors ?? 0) >= 1,
    `expected row-fallback-error errors>=1, got ${processFinal?.progress?.errors}`,
  );
  assert(
    (processFinal?.execution?.rowFallbackErrors ?? 0) >= 1,
    `expected row-fallback-error rowFallbackErrors>=1, got ${processFinal?.execution?.rowFallbackErrors}`,
  );
  const hasErrorOutcome = Array.isArray(processFinal?.outcomes)
    ? processFinal.outcomes.some(
        (outcome) =>
          outcome &&
          outcome.kind === 'error' &&
          outcome.stagingId === errorRowStagingId,
      )
    : false;
  assert(
    hasErrorOutcome,
    `expected row-fallback-error outcomes to include error for ${errorRowStagingId}`,
  );

  const batchRows = await listBatchRows(batchId);
  const errorRow = batchRows.find((row) => row?.id === errorRowStagingId);
  assert(errorRow, `expected to find error row ${errorRowStagingId}`);
  const errorDetail = String(errorRow.errorDetail ?? '');

  return {
    scenario: 'row-fallback-error',
    batchId,
    rows: rowsCount,
    errorRowStagingId,
    donorMatchStatus: donorMatchFinal.status,
    processStatus: processFinal.status,
    processProgress: processFinal.progress,
    execution: processFinal.execution,
    preflight: processFinal.preflight,
    errorRowStatus: errorRow.processingStatus,
    errorRowDetail: errorDetail,
  };
}

async function main() {
  if (!authToken) {
    console.warn(
      'WARN: No SMOKE_AUTH_TOKEN (or TWENTY_API_KEY) found. Requests may fail with 401.',
    );
  }

  console.log(
    `Starting bulk gift-batch smoke with rows=${rows}, scenarios=${requestedScenarios.join(',')}`,
  );

  const results = [];
  for (let index = 0; index < requestedScenarios.length; index += 1) {
    const scenario = requestedScenarios[index];
    const uniqueSuffix = `${Date.now()}_${scenario}_${index + 1}`;
    console.log(`\n=== Running scenario: ${scenario} ===`);

    let result;
    if (scenario === 'happy-path') {
      result = await runHappyPathScenario(rows, uniqueSuffix);
    } else if (scenario === 'mixed-routing') {
      result = await runMixedRoutingScenario(rows, uniqueSuffix);
    } else if (scenario === 'row-fallback-error') {
      result = await runRowFallbackErrorScenario(rows, uniqueSuffix);
    } else {
      throw new Error(`Unsupported scenario ${scenario}`);
    }

    results.push(result);
    console.log(`✅ Scenario succeeded: ${scenario}`);
    console.log(JSON.stringify(result, null, 2));

    if (scenarioDelayMs > 0 && index < requestedScenarios.length - 1) {
      console.log(
        `Waiting ${scenarioDelayMs}ms before next scenario to reduce rate-limit pressure...`,
      );
      await sleep(scenarioDelayMs);
    }
  }

  console.log('\n✅ Bulk gift-batch smoke run succeeded');
  console.log(JSON.stringify({ rows, scenarios: requestedScenarios, results }, null, 2));

  if (!keepBatch) {
    console.log(
      'Batches and rows are left in place for inspection. Pass --keep-batch is optional and currently no-op.',
    );
  }
}

main().catch((error) => {
  console.error('Bulk smoke failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
