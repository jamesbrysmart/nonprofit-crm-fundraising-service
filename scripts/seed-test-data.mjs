#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TIER = 'S';

const CORE_BATCH_SIZE = 40;
const CORE_BATCH_DELAY_MS = 700;
const GATEWAY_DELAY_MS = 4000;
const MAX_RETRIES = 4;

const DEFAULT_TWENTY_BASE = 'http://localhost:3000';
const DEFAULT_GATEWAY_BASE = 'http://localhost:4000';

const START_DATE = new Date('2024-02-01T00:00:00Z');
const END_DATE = new Date('2026-01-31T23:59:59Z');

const APPEALS = [
  { name: 'Annual Appeal 2024', startDate: '2024-10-15', endDate: '2024-12-31', appealType: 'annual' },
  { name: 'Spring Appeal 2025', startDate: '2025-03-01', endDate: '2025-05-31', appealType: 'spring' },
  { name: 'Emergency Appeal 2025', startDate: '2025-08-10', endDate: '2025-09-10', appealType: 'emergency' },
  { name: 'Year-End Appeal 2025', startDate: '2025-11-15', endDate: '2025-12-31', appealType: 'year_end' },
  { name: 'Spring Appeal 2026', startDate: '2026-02-01', endDate: '2026-04-30', appealType: 'spring' },
  { name: 'Community Event 2026', startDate: '2026-01-15', endDate: '2026-02-15', appealType: 'event' },
];

const COUNTS = {
  people: 300,
  households: 60,
  companies: 40,
  appeals: 6,
  snapshots: 12,
  recurringAgreements: 80,
  gifts: 600,
  giftStaging: 120,
  opportunities: 25,
  giftPayouts: 20,
};

const BATCH_FIXTURE_COUNTS = {
  cleanSmall: 15,
  mixedReview: 24,
};

const CURRENCY_MIX = [
  { code: 'USD', weight: 45 },
  { code: 'GBP', weight: 35 },
  { code: 'EUR', weight: 8 },
  { code: 'CAD', weight: 6 },
  { code: 'AUD', weight: 6 },
];

const PAYMENT_METHODS = [
  { value: 'card', weight: 45 },
  { value: 'direct_debit', weight: 25 },
  { value: 'bank_transfer', weight: 15 },
  { value: 'cash', weight: 5 },
  { value: 'cheque', weight: 5 },
  { value: 'other', weight: 5 },
];

const firstNames = [
  'Ava', 'Liam', 'Emma', 'Noah', 'Olivia', 'Elijah', 'Mia', 'Lucas', 'Amelia', 'Ethan',
  'Isla', 'Mason', 'Sophia', 'Logan', 'Grace', 'James', 'Emily', 'Henry', 'Harper', 'Jack',
  'Ella', 'George', 'Lily', 'Leo', 'Aria', 'Oliver', 'Freya', 'Theo', 'Ivy', 'Alex',
];

const lastNames = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Miller', 'Davis', 'Wilson', 'Moore', 'Taylor',
  'Anderson', 'Thomas', 'Jackson', 'White', 'Harris', 'Martin', 'Thompson', 'Garcia', 'Martinez', 'Robinson',
  'Clark', 'Lewis', 'Lee', 'Walker', 'Hall', 'Allen', 'Young', 'King', 'Wright', 'Scott',
];

const streetNames = [
  'Oak', 'Maple', 'Pine', 'Cedar', 'Elm', 'Park', 'Hill', 'Lake', 'View', 'Sunset',
  'Riverside', 'Meadow', 'High', 'Church', 'Mill', 'North', 'South', 'East', 'West', 'Market',
];

const cities = [
  { city: 'New York', state: 'NY', postcode: '10001', country: 'US' },
  { city: 'Chicago', state: 'IL', postcode: '60601', country: 'US' },
  { city: 'San Francisco', state: 'CA', postcode: '94103', country: 'US' },
  { city: 'Boston', state: 'MA', postcode: '02108', country: 'US' },
  { city: 'Austin', state: 'TX', postcode: '73301', country: 'US' },
  { city: 'London', state: 'Greater London', postcode: 'SW1A 1AA', country: 'GB' },
  { city: 'Manchester', state: 'Greater Manchester', postcode: 'M1 1AE', country: 'GB' },
  { city: 'Bristol', state: 'Bristol', postcode: 'BS1 4ST', country: 'GB' },
  { city: 'Toronto', state: 'ON', postcode: 'M5H 2N2', country: 'CA' },
  { city: 'Vancouver', state: 'BC', postcode: 'V6B 1A1', country: 'CA' },
  { city: 'Sydney', state: 'NSW', postcode: '2000', country: 'AU' },
  { city: 'Melbourne', state: 'VIC', postcode: '3000', country: 'AU' },
  { city: 'Dublin', state: 'Leinster', postcode: 'D02 X285', country: 'IE' },
];

const companyNames = [
  'Bright Horizon Foundation',
  'Northern Lights Trust',
  'Greenfield Partners',
  'Community First Bank',
  'Riverside Giving Circle',
  'Global Health Initiative',
  'Silver Oak Capital',
  'Unity Housing Group',
  'Future Minds Fund',
  'Atlas Consulting',
  'Cedar Grove Holdings',
  'Pinecrest Industries',
  'Summit Tech Labs',
  'Blue Harbor Logistics',
  'Evergreen Foods',
  'Northbridge Advisory',
  'Westwind Media',
  'HarborPoint Energy',
  'Hawthorne & Co',
  'Open Door Grants',
  'Fairview Manufacturing',
  'Stonebridge Legal',
  'Aurora Research',
  'VenturePath Ventures',
  'Morningstar Studios',
  'Lakeside Insurance',
  'Eastgate Retail',
  'Crescent Rail',
  'Ironwood Systems',
  'Hearthstone Construction',
  'Camden Arts Council',
  'Meadowbrook College',
  'Beacon Philanthropy',
  'Everwell Trust',
  'Unity Logistics',
  'Pioneer Community Fund',
  'Crownridge Industries',
  'Heritage Family Office',
  'Summit Grantmakers',
  'Riverbend Enterprises',
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function weightedPick(list) {
  const total = list.reduce((sum, item) => sum + item.weight, 0);
  const roll = Math.random() * total;
  let acc = 0;
  for (const item of list) {
    acc += item.weight;
    if (roll <= acc) return item.value ?? item.code;
  }
  return list[list.length - 1].value ?? list[list.length - 1].code;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomChoice(list) {
  return list[randomInt(0, list.length - 1)];
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function randomDateInRange(start, end) {
  const startMs = start.getTime();
  const endMs = end.getTime();
  const offset = Math.random() * (endMs - startMs);
  return new Date(startMs + offset);
}

function randomSeasonalDate() {
  const monthWeights = {
    0: 1.0,
    1: 1.0,
    2: 1.3,
    3: 1.3,
    4: 1.3,
    5: 1.0,
    6: 0.8,
    7: 0.8,
    8: 1.0,
    9: 1.0,
    10: 1.6,
    11: 1.6,
  };

  const months = [];
  const cursor = new Date(Date.UTC(START_DATE.getUTCFullYear(), START_DATE.getUTCMonth(), 1));
  const last = new Date(Date.UTC(END_DATE.getUTCFullYear(), END_DATE.getUTCMonth(), 1));

  while (cursor <= last) {
    months.push({
      year: cursor.getUTCFullYear(),
      month: cursor.getUTCMonth(),
      weight: monthWeights[cursor.getUTCMonth()] ?? 1.0,
    });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  const { year, month } = weightedPick(months.map((m) => ({ ...m, value: m })));
  const base = new Date(Date.UTC(year, month, 1));
  const end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59));
  const boundedStart = base < START_DATE ? START_DATE : base;
  const boundedEnd = end > END_DATE ? END_DATE : end;
  return randomDateInRange(boundedStart, boundedEnd);
}

function randomAddress() {
  const city = randomChoice(cities);
  const streetNumber = randomInt(10, 999);
  const streetName = randomChoice(streetNames);
  return {
    addressStreet1: `${streetNumber} ${streetName} St`,
    addressStreet2: Math.random() < 0.2 ? `Apt ${randomInt(1, 20)}` : undefined,
    addressCity: city.city,
    addressState: city.state,
    addressPostcode: city.postcode,
    addressCountry: city.country,
  };
}

function pickCurrency() {
  return weightedPick(CURRENCY_MIX);
}

function amountForBand() {
  const roll = Math.random();
  if (roll < 0.6) return randomInt(10, 100);
  if (roll < 0.9) return randomInt(100, 500);
  if (roll < 0.98) return randomInt(500, 2000);
  return randomInt(2000, 10000);
}

function toMicros(amount) {
  return Math.round(amount * 1_000_000);
}

function buildAmount(amount, currencyCode) {
  return {
    amountMicros: toMicros(amount),
    currencyCode,
  };
}

function pickPaymentMethod() {
  return weightedPick(PAYMENT_METHODS);
}

function splitBatch(items, size) {
  const batches = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}

class RateLimiter {
  constructor(minIntervalMs) {
    this.minIntervalMs = minIntervalMs;
    this.lastTime = 0;
  }

  async wait() {
    const now = Date.now();
    const earliest = this.lastTime + this.minIntervalMs;
    if (now < earliest) {
      await sleep(earliest - now);
    }
    this.lastTime = Date.now();
  }
}

class HttpError extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

function loadApiKey() {
  if (process.env.TWENTY_API_KEY) return process.env.TWENTY_API_KEY;
  const candidates = [
    path.resolve(__dirname, '..', '.env'),
    path.resolve(__dirname, '..', '..', '..', '.env'),
  ];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const lines = fs.readFileSync(candidate, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      if (line.startsWith('TWENTY_API_KEY=')) {
        return line.split('=', 2)[1].trim().replace(/^['"]|['"]$/g, '');
      }
    }
  }
  return null;
}

async function requestJson({ method, url, body, headers, limiter }) {
  let attempt = 0;
  let backoff = 1000;
  while (attempt <= MAX_RETRIES) {
    attempt += 1;
    if (limiter) {
      await limiter.wait();
    }
    let response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (error) {
      if (attempt > MAX_RETRIES) {
        throw error;
      }
      await sleep(backoff);
      backoff *= 2;
      continue;
    }

    const text = await response.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch (error) {
      parsed = undefined;
    }

    if (response.status === 429 || response.status >= 500) {
      if (attempt > MAX_RETRIES) {
        throw new HttpError(`HTTP ${response.status}`, response.status, parsed);
      }
      const retryAfter = Number(response.headers.get('retry-after'));
      const waitMs = Number.isFinite(retryAfter) ? retryAfter * 1000 : backoff;
      await sleep(waitMs);
      backoff = Math.min(backoff * 2, 10_000);
      continue;
    }

    if (!response.ok) {
      throw new HttpError(`HTTP ${response.status}`, response.status, parsed);
    }
    return parsed;
  }
  throw new Error('unexpected request retry exhaustion');
}

async function batchCreate({ baseUrl, endpoint, items, limiter, label }) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };

  async function sendBatch(batchItems) {
    const url = `${baseUrl}/batch/${endpoint}`;
    return requestJson({ method: 'POST', url, body: batchItems, headers, limiter });
  }

  async function attempt(batchItems, depth = 0) {
    if (batchItems.length === 0) return [];
    try {
      const response = await sendBatch(batchItems);
      return response?.data?.[`create${label}`] || [];
    } catch (error) {
      if (!(error instanceof HttpError) || batchItems.length === 1) {
        console.warn(`Batch ${endpoint} failed (size=${batchItems.length}):`, error.body?.messages || error.message);
        return [];
      }
      const mid = Math.floor(batchItems.length / 2);
      const left = await attempt(batchItems.slice(0, mid), depth + 1);
      const right = await attempt(batchItems.slice(mid), depth + 1);
      return [...left, ...right];
    }
  }

  const batches = splitBatch(items, CORE_BATCH_SIZE);
  const results = [];
  for (const batchItems of batches) {
    const created = await attempt(batchItems);
    results.push(...created);
  }
  return results;
}

async function createStagingRow(payload, gatewayLimiter, gatewayBase) {
  const url = `${gatewayBase}/api/fundraising/gift-staging`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };
  return requestJson({ method: 'POST', url, body: payload, headers, limiter: gatewayLimiter });
}

async function updateStagingStatus(stagingId, payload, gatewayLimiter, gatewayBase) {
  const url = `${gatewayBase}/api/fundraising/gift-staging/${stagingId}/status`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };
  return requestJson({ method: 'PATCH', url, body: payload, headers, limiter: gatewayLimiter });
}

async function processStaging(stagingId, gatewayLimiter, gatewayBase) {
  const url = `${gatewayBase}/api/fundraising/gift-staging/${stagingId}/process`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };
  return requestJson({ method: 'POST', url, headers, limiter: gatewayLimiter });
}

async function createGiftBatch(payload, gatewayLimiter, gatewayBase) {
  const url = `${gatewayBase}/api/fundraising/gift-batches`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };
  return requestJson({ method: 'POST', url, body: payload, headers, limiter: gatewayLimiter });
}

function requireNonEmptyIds(label, ids, minCount = 1) {
  if (!Array.isArray(ids) || ids.length < minCount) {
    throw new Error(`${label}: expected at least ${minCount} records, got ${Array.isArray(ids) ? ids.length : 0}`);
  }
}

function extractCreatedId(response, pathLabel) {
  const id = response?.data?.giftStaging?.id;
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new Error(`${pathLabel}: create gift staging response missing id`);
  }
  return id.trim();
}

function buildHouseholds(count) {
  return Array.from({ length: count }, (_, i) => {
    const lastName = randomChoice(lastNames);
    const address = randomAddress();
    return {
      name: `Seed Household ${i + 1}`,
      envelopeName: `The ${lastName} Household`,
      salutationFormal: `The ${lastName} Household`,
      salutationInformal: `${lastName} Family`,
      mailingAddress: address,
    };
  });
}

function buildPeople(peopleCount, households) {
  const people = [];
  let remaining = peopleCount;
  const householdMembers = [];

  const householdSizes = households.map(() => {
    const roll = Math.random();
    if (roll < 0.7) return 2;
    if (roll < 0.9) return 3;
    return 4;
  });

  householdSizes.forEach((size, idx) => {
    householdMembers[idx] = size;
  });

  households.forEach((household, idx) => {
    const members = householdMembers[idx];
    for (let i = 0; i < members; i += 1) {
      const firstName = randomChoice(firstNames);
      const lastName = randomChoice(lastNames);
      const email =
        Math.random() < 0.8 ? `${firstName}.${lastName}.${people.length + 1}@example.org`.toLowerCase() : undefined;
      const mailingAddress = Math.random() < 0.7 ? household.mailingAddress : undefined;
      people.push({
        name: { firstName, lastName },
        emails: email ? { primaryEmail: email } : undefined,
        mailingAddress,
        householdId: household.id,
      });
      remaining -= 1;
    }
  });

  while (remaining > 0) {
    const firstName = randomChoice(firstNames);
    const lastName = randomChoice(lastNames);
    const email =
      Math.random() < 0.8 ? `${firstName}.${lastName}.${people.length + 1}@example.org`.toLowerCase() : undefined;
    const mailingAddress = Math.random() < 0.7 ? randomAddress() : undefined;
    people.push({
      name: { firstName, lastName },
      emails: email ? { primaryEmail: email } : undefined,
      mailingAddress,
    });
    remaining -= 1;
  }

  return people;
}

function buildCompanies(count) {
  return Array.from({ length: count }, (_, i) => ({
    name: companyNames[i % companyNames.length],
    address: randomAddress(),
  }));
}

function buildOpportunities(count, companyIds, personIds) {
  const opportunities = [];
  const stages = [
    { stage: 'PROPOSAL', count: 6 },
    { stage: 'MEETING', count: 4 },
    { stage: 'WON', count: 8 },
    { stage: 'LOST', count: 5 },
    { stage: 'WITHDRAWN', count: 2 },
  ];
  const stageList = stages.flatMap((entry) => Array(entry.count).fill(entry.stage));
  for (let i = 0; i < count; i += 1) {
    const stage = stageList[i] || 'NEW';
    const opportunityType = i % 2 === 0 ? 'grant' : 'major_gift';
    const currency = pickCurrency();
    const amountValue = randomInt(1000, 20000);
    opportunities.push({
      name: `Seed Opportunity ${i + 1}`,
      stage,
      opportunityType,
      amount: buildAmount(amountValue, currency),
      closeDate: formatDate(randomSeasonalDate()),
      companyId: randomChoice(companyIds),
      pointOfContactId: randomChoice(personIds),
    });
  }
  return opportunities;
}

function buildRecurringAgreements(count, personIds) {
  const agreements = [];
  const statuses = [
    ...Array(50).fill('active'),
    ...Array(15).fill('canceled'),
    ...Array(10).fill('completed'),
    ...Array(5).fill('delinquent'),
  ];
  const providers = ['stripe', 'gocardless', 'manual', 'imported'];
  for (let i = 0; i < count; i += 1) {
    const status = statuses[i] || 'active';
    const cadenceRoll = Math.random();
    let cadence = 'monthly';
    let intervalCount = 1;
    if (cadenceRoll > 0.7 && cadenceRoll <= 0.9) cadence = 'quarterly';
    if (cadenceRoll > 0.9) cadence = 'annual';
    const currency = pickCurrency();
    const amountValue = randomInt(10, 200);
    const startDate = randomDateInRange(new Date('2024-02-01'), new Date('2025-12-01'));
    const nextExpectedAt =
      status === 'active'
        ? formatDate(addDays(new Date('2026-02-01'), randomInt(0, 30)))
        : formatDate(addDays(new Date('2025-11-01'), randomInt(0, 30)));
    agreements.push({
      name: `Seed Recurring Agreement ${i + 1}`,
      donorId: randomChoice(personIds),
      status,
      cadence,
      intervalCount,
      amount: buildAmount(amountValue, currency),
      startDate: formatDate(startDate),
      nextExpectedAt,
      provider: randomChoice(providers),
      autoProcessEnabled: status === 'active',
    });
  }
  return agreements;
}

function buildGiftPayouts(count) {
  const payouts = [];
  for (let i = 0; i < count; i += 1) {
    const currency = pickCurrency();
    const gross = randomInt(5000, 50000);
    const fee = Math.round(gross * 0.022);
    const net = gross - fee;
    const statusRoll = Math.random();
    let status = 'reconciled';
    if (statusRoll < 0.25) status = 'pending';
    if (statusRoll < 0.1) status = 'variance';
    payouts.push({
      name: `Seed Payout ${i + 1}`,
      sourceSystem: randomChoice(['stripe', 'gocardless', 'paypal', 'manual_bank']),
      payoutReference: `PO-${Date.now()}-${i + 1}`,
      depositDate: formatDate(addDays(new Date('2025-01-01'), i * 14)),
      depositGrossAmount: buildAmount(gross, currency),
      depositFeeAmount: buildAmount(fee, currency),
      depositNetAmount: buildAmount(net, currency),
      expectedItemCount: randomInt(10, 40),
      status,
      varianceAmount: status === 'variance' ? buildAmount(randomInt(10, 250), currency) : undefined,
      varianceReason: status === 'variance' ? 'Fee mismatch' : undefined,
    });
  }
  return payouts;
}

function chooseGiftDateForDonor(donorId, donorProfiles) {
  const profile = donorProfiles.get(donorId);
  if (profile?.type === 'lapsed') {
    return randomDateInRange(new Date('2024-02-01'), new Date('2025-01-31'));
  }
  if (profile?.type === 'new') {
    return randomDateInRange(new Date('2025-11-01'), END_DATE);
  }
  return randomSeasonalDate();
}

function buildGifts(count, donorIds, companyIds, appealIds, opportunityIds, recurringIds, payoutIds, donorProfiles, highValueDonors) {
  const gifts = [];
  for (let i = 0; i < count; i += 1) {
    const donorId = randomChoice(donorIds);
    const currency = pickCurrency();
    let amountValue = amountForBand();
    if (highValueDonors.has(donorId)) {
      amountValue = Math.max(amountValue, randomInt(2000, 10000));
    }
    const paymentMethod = pickPaymentMethod();
    const giftDate = chooseGiftDateForDonor(donorId, donorProfiles);
    const isRecurring = Math.random() < 0.25 && recurringIds.length > 0;
    const recurringAgreementId = isRecurring ? randomChoice(recurringIds) : undefined;
    const isCompanyGift = Math.random() < 0.08;
    const companyId = isCompanyGift ? randomChoice(companyIds) : undefined;
    const opportunityId =
      Math.random() < 0.12 && opportunityIds.length > 0 ? randomChoice(opportunityIds) : undefined;
    const appealId = Math.random() < 0.85 ? randomChoice(appealIds) : undefined;
    const giftPayoutId = Math.random() < 0.35 ? randomChoice(payoutIds) : undefined;
    const inKind = Math.random() < 0.02;
    const feeAmount = paymentMethod === 'card' || paymentMethod === 'direct_debit'
      ? buildAmount(Math.max(1, Math.round(amountValue * 0.022)), currency)
      : undefined;

    gifts.push({
      name: `Seed Gift ${i + 1}`,
      donorId,
      companyId,
      opportunityId,
      appealId,
      recurringAgreementId,
      giftPayoutId,
      amount: buildAmount(amountValue, currency),
      feeAmount,
      paymentMethod,
      intakeSource: Math.random() < 0.4 ? 'manual_ui' : 'portal',
      giftDate: formatDate(giftDate),
      externalId: `seed-${Date.now()}-gift-${i + 1}`,
      isInKind: inKind,
      inKindDescription: inKind ? 'In-kind donation' : undefined,
      estimatedValue: inKind ? amountValue : undefined,
    });
  }
  return gifts;
}

function buildStagingPayloads(count, donorIds, appealIds, recurringIds, payoutIds, companyIds) {
  const staging = [];
  for (let i = 0; i < count; i += 1) {
    const currency = pickCurrency();
    const amountValue = amountForBand();
    const base = {
      amount: buildAmount(amountValue, currency),
      intakeSource: randomChoice(['manual_ui', 'portal', 'csv_import']),
      paymentMethod: pickPaymentMethod(),
      giftDate: formatDate(randomSeasonalDate()),
      appealId: Math.random() < 0.7 ? randomChoice(appealIds) : undefined,
      giftPayoutId: Math.random() < 0.3 ? randomChoice(payoutIds) : undefined,
    };
    if (Math.random() < 0.75) {
      base.donorId = randomChoice(donorIds);
    } else if (Math.random() < 0.6) {
      const firstName = randomChoice(firstNames);
      const lastName = randomChoice(lastNames);
      base.donorFirstName = firstName;
      base.donorLastName = lastName;
      if (Math.random() < 0.5) {
        base.donorEmail = `${firstName}.${lastName}.${i + 1}@example.org`.toLowerCase();
      }
    }

    if (Math.random() < 0.2 && recurringIds.length > 0) {
      base.recurringAgreementId = randomChoice(recurringIds);
      base.giftIntent = 'recurring';
    }

    if (Math.random() < 0.1) {
      base.giftIntent = 'grant';
      base.organizationName = randomChoice(companyNames);
      if (Math.random() < 0.3) {
        base.companyId = randomChoice(companyIds);
      }
    }

    staging.push(base);
  }
  return staging;
}

function applyStagingBlockers(payload, counts) {
  if (counts.missingGiftDate < 3) {
    delete payload.giftDate;
    counts.missingGiftDate += 1;
  }
  if (counts.missingIdentity < 5) {
    delete payload.donorId;
    delete payload.donorFirstName;
    delete payload.donorLastName;
    delete payload.donorEmail;
    counts.missingIdentity += 1;
  }
  if (counts.missingRecurring < 3) {
    payload.giftIntent = 'recurring';
    delete payload.recurringAgreementId;
    counts.missingRecurring += 1;
  }
  if (counts.missingCompany < 2) {
    payload.giftIntent = 'grant';
    payload.organizationName = randomChoice(companyNames);
    delete payload.companyId;
    counts.missingCompany += 1;
  }
  if (counts.missingAppeal < 4) {
    delete payload.appealId;
    counts.missingAppeal += 1;
  }
  if (counts.missingPayout < 4) {
    delete payload.giftPayoutId;
    counts.missingPayout += 1;
  }
  if (counts.missingPayment < 4) {
    delete payload.paymentMethod;
    counts.missingPayment += 1;
  }
}

const API_KEY = loadApiKey();
if (!API_KEY) {
  console.error('TWENTY_API_KEY not found in environment or .env');
  process.exit(1);
}

const twentyBase = (process.env.TWENTY_BASE || DEFAULT_TWENTY_BASE).replace(/\/+$/, '');
const gatewayBase = (process.env.GATEWAY_BASE || DEFAULT_GATEWAY_BASE).replace(/\/+$/, '');
const coreBase = `${twentyBase}/rest`;

const coreLimiter = new RateLimiter(CORE_BATCH_DELAY_MS);
const gatewayLimiter = new RateLimiter(GATEWAY_DELAY_MS);

async function main() {
  console.log(`Seed script starting (tier=${TIER}).`);
  console.log(`Core base: ${coreBase}`);
  console.log(`Gateway base: ${gatewayBase}`);

  console.log('Creating appeals...');
  const appealsCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'appeals',
    items: APPEALS,
    limiter: coreLimiter,
    label: 'Appeals',
  });
  const appealIds = appealsCreated.map((appeal) => appeal.id);
  requireNonEmptyIds('appeals', appealIds, 1);

  console.log('Creating solicitation snapshots...');
  const snapshotItems = [];
  for (let i = 0; i < COUNTS.snapshots; i += 1) {
    const appealId = randomChoice(appealIds);
    const countSolicited = randomInt(200, 5000);
    const capturedAt = addDays(new Date(APPEALS[i % APPEALS.length].startDate), randomInt(-7, 7));
    snapshotItems.push({
      name: `Seed Snapshot ${i + 1}`,
      appealId,
      countSolicited,
      source: 'Seed import',
      capturedAt: capturedAt.toISOString(),
    });
  }
  for (const snapshot of snapshotItems) {
    await requestJson({
      method: 'POST',
      url: `${coreBase}/solicitationSnapshots`,
      body: snapshot,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
      limiter: coreLimiter,
    });
  }

  console.log('Creating households...');
  const households = buildHouseholds(COUNTS.households);
  const householdsCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'households',
    items: households,
    limiter: coreLimiter,
    label: 'Households',
  });
  const householdByName = new Map(householdsCreated.map((household) => [household.name, household.id]));
  households.forEach((household) => {
    household.id = householdByName.get(household.name);
  });

  console.log('Creating people...');
  const people = buildPeople(COUNTS.people, households);
  const peopleCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'people',
    items: people,
    limiter: coreLimiter,
    label: 'People',
  });
  const personIds = peopleCreated.map((person) => person.id);
  requireNonEmptyIds('people', personIds, 20);

  console.log('Setting household primary contacts...');
  for (let i = 0; i < households.length; i += 1) {
    const householdId = households[i].id;
    const primary = peopleCreated.find((person) => person.householdId === householdId);
    if (!primary) continue;
    await requestJson({
      method: 'PATCH',
      url: `${coreBase}/households/${householdId}`,
      body: { primaryContactId: primary.id },
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
      limiter: coreLimiter,
    });
  }

  console.log('Creating companies...');
  const companies = buildCompanies(COUNTS.companies);
  const companiesCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'companies',
    items: companies,
    limiter: coreLimiter,
    label: 'Companies',
  });
  const companyIds = companiesCreated.map((company) => company.id);
  requireNonEmptyIds('companies', companyIds, 10);

  console.log('Creating opportunities...');
  const opportunities = buildOpportunities(COUNTS.opportunities, companyIds, personIds);
  const opportunitiesCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'opportunities',
    items: opportunities,
    limiter: coreLimiter,
    label: 'Opportunities',
  });
  const opportunityIds = opportunitiesCreated.map((opp) => opp.id);

  console.log('Creating recurring agreements...');
  const recurringAgreements = buildRecurringAgreements(COUNTS.recurringAgreements, personIds);
  const recurringCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'recurringAgreements',
    items: recurringAgreements,
    limiter: coreLimiter,
    label: 'RecurringAgreements',
  });
  const recurringIds = recurringCreated.map((rec) => rec.id);

  console.log('Creating gift payouts...');
  const payoutItems = buildGiftPayouts(COUNTS.giftPayouts);
  const payoutsCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'giftPayouts',
    items: payoutItems,
    limiter: coreLimiter,
    label: 'GiftPayouts',
  });
  const payoutIds = payoutsCreated.map((payout) => payout.id);

  console.log('Preparing donor profiles...');
  const donorProfiles = new Map();
  const shuffled = [...personIds].sort(() => Math.random() - 0.5);
  const lapsedCount = Math.floor(personIds.length * 0.15);
  const newCount = Math.floor(personIds.length * 0.1);
  shuffled.slice(0, lapsedCount).forEach((id) => donorProfiles.set(id, { type: 'lapsed' }));
  shuffled.slice(lapsedCount, lapsedCount + newCount).forEach((id) => donorProfiles.set(id, { type: 'new' }));
  const highValueDonors = new Set(shuffled.slice(lapsedCount + newCount, lapsedCount + newCount + 6));

  console.log('Creating gifts via core API...');
  const processedStagingCount = 70;
  const coreGiftCount = COUNTS.gifts - processedStagingCount;
  const gifts = buildGifts(
    coreGiftCount,
    personIds,
    companyIds,
    appealIds,
    opportunityIds,
    recurringIds,
    payoutIds,
    donorProfiles,
    highValueDonors,
  );
  await batchCreate({
    baseUrl: coreBase,
    endpoint: 'gifts',
    items: gifts,
    limiter: coreLimiter,
    label: 'Gifts',
  });

  console.log('Creating gift staging rows via gateway...');
  const stagingPayloads = buildStagingPayloads(
    COUNTS.giftStaging,
    personIds,
    appealIds,
    recurringIds,
    payoutIds,
    companyIds,
  );

  const stagingStatuses = [
    ...Array(70).fill('processed'),
    ...Array(20).fill('pending'),
    ...Array(8).fill('ready_for_process'),
    ...Array(4).fill('dedupe_review'),
    ...Array(4).fill('duplicate_blocked'),
    ...Array(6).fill('validation_failed'),
    ...Array(6).fill('process_failed'),
    ...Array(2).fill('cancelled'),
  ];

  const stagingResults = [];
  let missingGiftDateCount = 0;
  let missingIdentityCount = 0;
  let missingRecurringCount = 0;
  let missingCompanyCount = 0;
  let missingAppealCount = 0;
  let missingPayoutCount = 0;
  let missingPaymentCount = 0;

  for (let i = 0; i < stagingPayloads.length; i += 1) {
    const status = stagingStatuses[i] || 'pending';
    const payload = stagingPayloads[i];

    const allowBlockers = status !== 'processed' && status !== 'ready_for_process';

    if (allowBlockers && missingGiftDateCount < 3) {
      delete payload.giftDate;
      missingGiftDateCount += 1;
    }
    if (allowBlockers && missingIdentityCount < 5) {
      delete payload.donorId;
      delete payload.donorFirstName;
      delete payload.donorLastName;
      delete payload.donorEmail;
      missingIdentityCount += 1;
    }
    if (allowBlockers && missingRecurringCount < 3) {
      payload.giftIntent = 'recurring';
      delete payload.recurringAgreementId;
      missingRecurringCount += 1;
    }
    if (allowBlockers && missingCompanyCount < 2) {
      payload.giftIntent = 'grant';
      payload.organizationName = randomChoice(companyNames);
      delete payload.companyId;
      missingCompanyCount += 1;
    }

    if (allowBlockers && missingAppealCount < 10) {
      delete payload.appealId;
      missingAppealCount += 1;
    }
    if (allowBlockers && missingPayoutCount < 10) {
      delete payload.giftPayoutId;
      missingPayoutCount += 1;
    }
    if (allowBlockers && missingPaymentCount < 10) {
      delete payload.paymentMethod;
      missingPaymentCount += 1;
    }

    const result = await createStagingRow(payload, gatewayLimiter, gatewayBase);
    stagingResults.push({
      id: result?.data?.giftStaging?.id,
      rawPayload: result?.meta?.rawPayload,
    });
  }
  const createdStagingIds = stagingResults.map((row) => row.id).filter(Boolean);
  requireNonEmptyIds('gift staging rows', createdStagingIds, Math.floor(COUNTS.giftStaging * 0.8));

  console.log('Updating staging statuses...');
  for (let i = 0; i < stagingResults.length; i += 1) {
    const status = stagingStatuses[i] || 'pending';
    const staging = stagingResults[i];
    if (!staging.id) continue;
    if (status === 'processed') {
      await updateStagingStatus(
        staging.id,
        {
          processingStatus: 'ready_for_process',
          validationStatus: 'passed',
          dedupeStatus: 'passed',
          rawPayload: staging.rawPayload,
        },
        gatewayLimiter,
        gatewayBase,
      );
      await processStaging(staging.id, gatewayLimiter, gatewayBase);
      continue;
    }

    const update = { processingStatus: status };
    if (status === 'dedupe_review' || status === 'duplicate_blocked') {
      update.dedupeStatus = status;
      update.processingStatus = 'pending';
    }
    if (status === 'validation_failed') {
      update.validationStatus = 'failed';
      update.processingStatus = 'pending';
    }
    if (status === 'process_failed') {
      update.processingStatus = 'process_failed';
    }
    if (status === 'cancelled') {
      update.processingStatus = 'cancelled';
    }
    await updateStagingStatus(staging.id, update, gatewayLimiter, gatewayBase);
  }

  console.log('Creating explicit gift batch fixtures (unprocessed)...');
  const batchFixturePrefix = `Seed Batch ${new Date().toISOString().slice(0, 10)}`;
  const cleanBatchResponse = await createGiftBatch(
    {
      name: `${batchFixturePrefix} - Clean Small`,
      source: 'csv_import',
      status: 'open',
      expectedCount: BATCH_FIXTURE_COUNTS.cleanSmall,
      notes: 'Seed fixture: clean small gift batch (leave unprocessed)',
    },
    gatewayLimiter,
    gatewayBase,
  );
  const mixedBatchResponse = await createGiftBatch(
    {
      name: `${batchFixturePrefix} - Mixed Review`,
      source: 'csv_import',
      status: 'open',
      expectedCount: BATCH_FIXTURE_COUNTS.mixedReview,
      notes: 'Seed fixture: mixed review gift batch (leave unprocessed)',
    },
    gatewayLimiter,
    gatewayBase,
  );
  const cleanBatchId = cleanBatchResponse?.data?.createGiftBatch?.id;
  const mixedBatchId = mixedBatchResponse?.data?.createGiftBatch?.id;
  if (!cleanBatchId || !mixedBatchId) {
    throw new Error('Failed to create one or more gift batch fixtures');
  }

  const cleanBatchRows = [];
  const cleanPayloads = buildStagingPayloads(
    BATCH_FIXTURE_COUNTS.cleanSmall,
    personIds,
    appealIds,
    recurringIds,
    payoutIds,
    companyIds,
  ).map((payload) => {
    const next = { ...payload };
    next.giftBatchId = cleanBatchId;
    next.giftDate = next.giftDate || formatDate(randomSeasonalDate());
    if (!next.donorId && !next.companyId) {
      next.donorId = randomChoice(personIds);
      delete next.donorFirstName;
      delete next.donorLastName;
      delete next.donorEmail;
    }
    return next;
  });

  for (let i = 0; i < cleanPayloads.length; i += 1) {
    const result = await createStagingRow(cleanPayloads[i], gatewayLimiter, gatewayBase);
    const stagingId = extractCreatedId(result, `clean batch row ${i + 1}`);
    cleanBatchRows.push(stagingId);
    await updateStagingStatus(
      stagingId,
      {
        processingStatus: 'ready_for_process',
        validationStatus: 'passed',
        dedupeStatus: 'passed',
        giftBatchId: cleanBatchId,
      },
      gatewayLimiter,
      gatewayBase,
    );
  }

  const mixedBatchRows = [];
  const mixedPayloads = buildStagingPayloads(
    BATCH_FIXTURE_COUNTS.mixedReview,
    personIds,
    appealIds,
    recurringIds,
    payoutIds,
    companyIds,
  ).map((payload) => ({ ...payload, giftBatchId: mixedBatchId }));
  const mixedStatuses = [
    ...Array(10).fill('ready_for_process'),
    ...Array(6).fill('pending'),
    ...Array(3).fill('dedupe_review'),
    ...Array(2).fill('duplicate_blocked'),
    ...Array(2).fill('validation_failed'),
    ...Array(1).fill('process_failed'),
  ];
  const mixedBlockerCounts = {
    missingGiftDate: 0,
    missingIdentity: 0,
    missingRecurring: 0,
    missingCompany: 0,
    missingAppeal: 0,
    missingPayout: 0,
    missingPayment: 0,
  };

  for (let i = 0; i < mixedPayloads.length; i += 1) {
    const payload = mixedPayloads[i];
    const status = mixedStatuses[i] || 'pending';
    if (status !== 'ready_for_process') {
      applyStagingBlockers(payload, mixedBlockerCounts);
    } else {
      if (!payload.giftDate) {
        payload.giftDate = formatDate(randomSeasonalDate());
      }
      if (!payload.donorId && !payload.companyId) {
        payload.donorId = randomChoice(personIds);
        delete payload.donorFirstName;
        delete payload.donorLastName;
        delete payload.donorEmail;
      }
    }

    const result = await createStagingRow(payload, gatewayLimiter, gatewayBase);
    const stagingId = extractCreatedId(result, `mixed batch row ${i + 1}`);
    mixedBatchRows.push(stagingId);

    const statusUpdate = { processingStatus: status, giftBatchId: mixedBatchId };
    if (status === 'ready_for_process') {
      statusUpdate.validationStatus = 'passed';
      statusUpdate.dedupeStatus = 'passed';
    } else if (status === 'dedupe_review' || status === 'duplicate_blocked') {
      statusUpdate.processingStatus = 'pending';
      statusUpdate.dedupeStatus = status;
    } else if (status === 'validation_failed') {
      statusUpdate.processingStatus = 'pending';
      statusUpdate.validationStatus = 'failed';
    }
    await updateStagingStatus(stagingId, statusUpdate, gatewayLimiter, gatewayBase);
  }

  console.log('Seed data complete.');
  console.log('Seed summary:');
  console.log(`- Base staged rows created: ${createdStagingIds.length}`);
  console.log(`- Gift batch fixture (clean): ${cleanBatchId} rows=${cleanBatchRows.length}`);
  console.log(`- Gift batch fixture (mixed): ${mixedBatchId} rows=${mixedBatchRows.length}`);
  console.log('- Gift batches are intentionally left unprocessed in v1; use UI "Process batch" to run.');
}

main().catch((error) => {
  console.error('Seed script failed:', error);
  process.exit(1);
});
