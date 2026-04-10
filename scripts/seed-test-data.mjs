#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TIER = 'S';
const SEED_ONLY = (process.env.SEED_ONLY || '').trim().toLowerCase();

function envInt(name, fallback) {
  const raw = process.env[name];
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }

  return parsed;
}

const CORE_BATCH_SIZE = 40;
const CORE_BATCH_DELAY_MS = envInt('SEED_CORE_BATCH_DELAY_MS', 700);
// Keep local demo seeding close to the 600-800ms pacing we use elsewhere and rely on request retries for 429s.
const GATEWAY_DELAY_MS = envInt('SEED_GATEWAY_DELAY_MS', 800);
const MAX_RETRIES = 4;

const DEFAULT_TWENTY_BASE = 'http://localhost:3000';
const DEFAULT_GATEWAY_BASE = 'http://localhost:4000';

const START_DATE = new Date('2024-07-01T00:00:00Z');
const END_DATE = new Date('2026-06-30T23:59:59Z');

const FUNDS = [
  {
    name: 'Community Resilience Fund',
    code: 'COMM-RES',
    description: 'Supports local resilience and rapid-response community work.',
    isActive: true,
  },
  {
    name: 'Clean Rivers Fund',
    code: 'CLEAN-RIVERS',
    description: 'Protects rivers, waterways, and nearby communities from sewage pollution.',
    isActive: true,
  },
  {
    name: 'Wetlands Recovery Fund',
    code: 'WETLANDS',
    description: 'Restores wetlands and wildlife habitats across priority regions.',
    isActive: true,
  },
  {
    name: 'Youth Climate Action Fund',
    code: 'YOUTH-CLIMATE',
    description: 'Backs youth-led environmental campaigning and education.',
    isActive: true,
  },
];

const APPEALS = [
  { name: 'Annual Appeal 2024', startDate: '2024-10-15', endDate: '2024-12-31', appealType: 'annual' },
  { name: 'Spring Appeal 2025', startDate: '2025-03-01', endDate: '2025-05-31', appealType: 'spring' },
  { name: 'Emergency Appeal 2025', startDate: '2025-08-10', endDate: '2025-09-10', appealType: 'emergency' },
  { name: 'Year-End Appeal 2025', startDate: '2025-11-15', endDate: '2025-12-31', appealType: 'year_end' },
  { name: 'Spring Appeal 2026', startDate: '2026-02-01', endDate: '2026-04-30', appealType: 'spring' },
  { name: 'Community Event 2026', startDate: '2026-01-15', endDate: '2026-02-15', appealType: 'event' },
];

const DEMO_CAMPAIGN = {
  fundName: 'Clean Rivers Fund',
  priorAppeal: {
    name: 'Save Our Rivers 2024',
    startDate: '2024-09-15',
    endDate: '2024-12-31',
    appealType: 'public_campaign',
    description: 'A campaign to restore river health and build public momentum for cleaner waterways.',
    goalAmount: buildAmount(180000, 'GBP'),
    budgetAmount: buildAmount(28000, 'GBP'),
    targetSolicitedCount: 2400,
    snapshots: [
      {
        countSolicited: 1650,
        source: 'Mailing list export',
        capturedAt: '2024-10-01T09:00:00.000Z',
      },
    ],
    rollups: {
      raisedAmount: buildAmount(187600, 'GBP'),
      giftCount: 412,
      donorCount: 366,
      responseRate: 0.152,
      costPerPound: 0.15,
      lastGiftAt: '2024-12-29',
    },
  },
  activeAppeal: {
    name: 'End Sewage Pollution',
    startDate: '2026-03-22',
    endDate: '2026-05-31',
    appealType: 'public_campaign',
    description: 'A public appeal to end sewage pollution and protect river health across the UK.',
    goalAmount: buildAmount(250000, 'GBP'),
    budgetAmount: buildAmount(42000, 'GBP'),
    targetSolicitedCount: 3200,
    snapshots: [
      {
        countSolicited: 2200,
        source: 'Launch email audience',
        capturedAt: '2026-03-23T09:00:00.000Z',
      },
      {
        countSolicited: 4800,
        source: 'Weekend donation portal traffic',
        capturedAt: '2026-03-29T19:00:00.000Z',
      },
    ],
    rollups: {
      raisedAmount: buildAmount(62850, 'GBP'),
      giftCount: 127,
      donorCount: 118,
      responseRate: 0.025,
      costPerPound: 0.67,
      lastGiftAt: '2026-03-30',
    },
  },
  household: {
    name: 'Pembroke Household',
    envelopeName: 'The Pembroke Household',
    salutationFormal: 'The Pembroke Household',
    salutationInformal: 'Charlotte and Daniel Pembroke',
    mailingAddress: {
      addressStreet1: '14 Riverside Close',
      addressCity: 'Bristol',
      addressState: 'Bristol',
      addressPostcode: 'BS1 4ST',
      addressCountry: 'GB',
    },
  },
  donor: {
    firstName: 'Charlotte',
    lastName: 'Pembroke',
    email: 'charlotte.pembroke@example.org',
  },
  supporters: [
    {
      firstName: 'Tom',
      lastName: 'Weaver',
      email: 'tom.weaver@example.org',
    },
    {
      firstName: 'Nadia',
      lastName: 'Hussain',
      email: 'nadia.hussain@example.org',
    },
  ],
  reconciliationDonors: [
    {
      firstName: 'Amelia',
      lastName: 'Reed',
      email: 'amelia.reed@example.org',
    },
    {
      firstName: 'George',
      lastName: 'Lewis',
      email: 'george.lewis@example.org',
    },
    {
      firstName: 'Priya',
      lastName: 'Shah',
      email: 'priya.shah@example.org',
    },
  ],
  reconciliation: {
    payouts: [
      {
        key: 'stripeSettled',
        name: 'End Sewage Pollution Stripe Payout - Recent weekend settled',
        payoutReference: 'STRIPE-ESP-20260330-01',
        sourceSystem: 'stripe',
        depositDate: '2026-03-30',
        depositGrossAmount: buildAmount(695, 'GBP'),
        depositFeeAmount: buildAmount(15, 'GBP'),
        depositNetAmount: buildAmount(680, 'GBP'),
        expectedItemCount: 4,
        status: 'reconciled',
        matchedGrossAmount: buildAmount(695, 'GBP'),
        matchedFeeAmount: buildAmount(15, 'GBP'),
        matchedGiftCount: 4,
        pendingStagingCount: 0,
        confirmedAt: '2026-03-30T10:45:00.000Z',
        note: 'Weekend portal gifts already reconciled against the End Sewage Pollution campaign.',
      },
      {
        key: 'stripePending',
        name: 'End Sewage Pollution Stripe Payout - Weekend review pending',
        payoutReference: 'STRIPE-ESP-20260331-02',
        sourceSystem: 'stripe',
        depositDate: '2026-03-31',
        depositGrossAmount: buildAmount(660, 'GBP'),
        depositFeeAmount: buildAmount(14, 'GBP'),
        depositNetAmount: buildAmount(646, 'GBP'),
        expectedItemCount: 6,
        status: 'partially_reconciled',
        matchedGrossAmount: buildAmount(420, 'GBP'),
        matchedFeeAmount: buildAmount(9, 'GBP'),
        matchedGiftCount: 3,
        pendingStagingCount: 3,
        note: 'Three weekend donations remain in staging review before this payout can be fully reconciled.',
      },
    ],
    gifts: [
      {
        name: 'Tom Weaver - End Sewage Pollution weekend',
        donorEmail: 'tom.weaver@example.org',
        amount: buildAmount(125, 'GBP'),
        paymentMethod: 'card',
        intakeSource: 'portal',
        giftDate: '2026-03-29',
        externalId: 'demo-esp-weekend-tom-01',
        payoutKey: 'stripeSettled',
      },
      {
        name: 'Nadia Hussain - End Sewage Pollution weekend',
        donorEmail: 'nadia.hussain@example.org',
        amount: buildAmount(60, 'GBP'),
        paymentMethod: 'card',
        intakeSource: 'portal',
        giftDate: '2026-03-29',
        externalId: 'demo-esp-weekend-nadia-01',
        payoutKey: 'stripeSettled',
      },
      {
        name: 'Amelia Reed - End Sewage Pollution weekend',
        donorEmail: 'amelia.reed@example.org',
        amount: buildAmount(250, 'GBP'),
        paymentMethod: 'card',
        intakeSource: 'portal',
        giftDate: '2026-03-29',
        externalId: 'demo-esp-weekend-amelia-01',
        payoutKey: 'stripeSettled',
      },
      {
        name: 'George Lewis - End Sewage Pollution weekend',
        donorEmail: 'george.lewis@example.org',
        amount: buildAmount(260, 'GBP'),
        paymentMethod: 'card',
        intakeSource: 'portal',
        giftDate: '2026-03-29',
        externalId: 'demo-esp-weekend-george-01',
        payoutKey: 'stripeSettled',
      },
      {
        name: 'Priya Shah - End Sewage Pollution weekend',
        donorEmail: 'priya.shah@example.org',
        amount: buildAmount(140, 'GBP'),
        paymentMethod: 'card',
        intakeSource: 'portal',
        giftDate: '2026-03-29',
        externalId: 'demo-esp-weekend-priya-01',
        payoutKey: 'stripePending',
      },
      {
        name: 'Amelia Reed - End Sewage Pollution follow-up',
        donorEmail: 'amelia.reed@example.org',
        amount: buildAmount(155, 'GBP'),
        paymentMethod: 'card',
        intakeSource: 'portal',
        giftDate: '2026-03-29',
        externalId: 'demo-esp-weekend-amelia-02',
        payoutKey: 'stripePending',
      },
      {
        name: 'George Lewis - End Sewage Pollution follow-up',
        donorEmail: 'george.lewis@example.org',
        amount: buildAmount(125, 'GBP'),
        paymentMethod: 'card',
        intakeSource: 'portal',
        giftDate: '2026-03-29',
        externalId: 'demo-esp-weekend-george-02',
        payoutKey: 'stripePending',
      },
    ],
  },
  weekendBatch: {
    name: 'End Sewage Pollution Weekend Response',
    source: 'portal',
    status: 'open',
    expectedCount: 50,
    notes:
      'Partner demo fixture: weekend donation portal response requiring Monday-morning review.',
    representativeRows: [
      {
        label: 'Ready - existing donor',
        status: 'ready_for_process',
        payload: {
          donorEmail: 'tom.weaver@example.org',
          amount: buildAmount(125, 'GBP'),
          paymentMethod: 'card',
          giftDate: '2026-03-29',
          intakeSource: 'portal',
          externalId: 'esp-weekend-ready-existing-donor',
          sourceFingerprint: 'esp-weekend-ready-existing-donor',
          donorFirstName: 'Tom',
          donorLastName: 'Weaver',
        },
      },
      {
        label: 'Needs review - donor match',
        status: 'needs_review',
        payload: {
          amount: buildAmount(85, 'GBP'),
          paymentMethod: 'card',
          giftDate: '2026-03-29',
          intakeSource: 'portal',
          externalId: 'esp-weekend-needs-review-donor',
          sourceFingerprint: 'esp-weekend-needs-review-donor',
          donorFirstName: 'Olivia',
          donorLastName: 'Walker',
          donorEmail: 'olivia.walker@example.org',
        },
      },
      {
        label: 'Duplicate blocked',
        status: 'duplicate_blocked',
        payload: {
          donorEmail: 'nadia.hussain@example.org',
          amount: buildAmount(60, 'GBP'),
          paymentMethod: 'card',
          giftDate: '2026-03-29',
          intakeSource: 'portal',
          externalId: 'esp-weekend-duplicate-blocked',
          sourceFingerprint: 'esp-weekend-duplicate-blocked',
          donorFirstName: 'Nadia',
          donorLastName: 'Hussain',
        },
      },
      {
        label: 'Validation failed - missing date',
        status: 'validation_failed',
        payload: {
          amount: buildAmount(42, 'GBP'),
          paymentMethod: 'card',
          intakeSource: 'portal',
          externalId: 'esp-weekend-validation-failed',
          sourceFingerprint: 'esp-weekend-validation-failed',
          donorFirstName: 'Maya',
          donorLastName: 'Green',
          donorEmail: 'maya.green@example.org',
        },
      },
      {
        label: 'Process failed - retry',
        status: 'process_failed',
        payload: {
          amount: buildAmount(250, 'GBP'),
          paymentMethod: 'card',
          giftDate: '2026-03-29',
          intakeSource: 'portal',
          externalId: 'esp-weekend-process-failed',
          sourceFingerprint: 'esp-weekend-process-failed',
          donorFirstName: 'Harper',
          donorLastName: 'Wells',
          donorEmail: 'harper.wells@example.org',
        },
      },
    ],
  },
};

const GIFT_AID_DEMO = {
  draftBatch: {
    periodLabel: 'March 2026 draft claim',
    notes:
      'Walkthrough fixture: current Gift Aid draft claim for the End Sewage Pollution campaign.',
  },
  donors: [
    {
      email: 'charlotte.pembroke@example.org',
      declarationStatus: 'active',
      declarationDate: '2024-11-22',
      coverageScope: 'past_and_future',
      source: 'paper_form',
      textVersion: 'uk-gift-aid-v1',
      mailingAddress: {
        addressStreet1: '14 Riverside Close',
        addressCity: 'Bristol',
        addressState: 'Bristol',
        addressPostcode: 'BS1 4ST',
        addressCountry: 'GB',
      },
    },
    {
      email: 'tom.weaver@example.org',
      declarationStatus: 'active',
      declarationDate: '2026-03-23',
      coverageScope: 'past_and_future',
      source: 'campaign_form',
      textVersion: 'uk-gift-aid-v1',
      mailingAddress: {
        addressStreet1: '18 River Lane',
        addressCity: 'Bath',
        addressState: 'Bath and North East Somerset',
        addressPostcode: 'BA1 5NJ',
        addressCountry: 'GB',
      },
    },
    {
      email: 'nadia.hussain@example.org',
      declarationStatus: 'active',
      declarationDate: '2026-03-24',
      coverageScope: 'past_and_future',
      source: 'campaign_form',
      textVersion: 'uk-gift-aid-v1',
      mailingAddress: {
        addressStreet1: '9 Quarry Street',
        addressCity: 'Leeds',
        addressState: 'West Yorkshire',
        addressPostcode: 'LS2 7PD',
        addressCountry: 'GB',
      },
    },
    {
      email: 'george.lewis@example.org',
      declarationStatus: 'active',
      declarationDate: '2026-03-25',
      coverageScope: 'past_and_future',
      source: 'campaign_form',
      textVersion: 'uk-gift-aid-v1',
      mailingAddress: {
        addressStreet1: '42 King Street',
        addressCity: 'Manchester',
        addressState: 'Greater Manchester',
        addressPostcode: 'M2 4WU',
        addressCountry: 'GB',
      },
    },
    {
      email: 'priya.shah@example.org',
      declarationStatus: 'active',
      declarationDate: '2026-03-25',
      coverageScope: 'past_and_future',
      source: 'campaign_form',
      textVersion: 'uk-gift-aid-v1',
      mailingAddress: {
        addressStreet1: '3 Victoria Terrace',
        addressCity: 'Birmingham',
        addressState: 'West Midlands',
        addressPostcode: 'B1 3HG',
        addressCountry: 'GB',
      },
    },
    {
      email: 'maya.green@example.org',
      firstName: 'Maya',
      lastName: 'Green',
      declarationStatus: 'active',
      declarationDate: '2026-03-26',
      coverageScope: 'past_and_future',
      source: 'campaign_form',
      textVersion: 'uk-gift-aid-v1',
      mailingAddress: {
        addressStreet1: '27 Orchard Way',
        addressCity: 'Oxford',
        addressState: 'Oxfordshire',
        addressPostcode: 'OX1 2JD',
        addressCountry: 'GB',
      },
    },
    {
      email: 'harper.wells@example.org',
      firstName: 'Harper',
      lastName: 'Wells',
      declarationStatus: 'active',
      declarationDate: '2026-03-27',
      coverageScope: 'past_and_future',
      source: 'campaign_form',
      textVersion: 'uk-gift-aid-v1',
      mailingAddress: {
        addressStreet1: '88 Elm Row',
        addressCity: 'York',
        addressState: 'North Yorkshire',
        addressPostcode: 'YO1 6BX',
        addressCountry: 'GB',
      },
    },
    {
      email: 'daniel.morris@example.org',
      firstName: 'Daniel',
      lastName: 'Morris',
      declarationStatus: 'active',
      declarationDate: '2026-03-28',
      coverageScope: 'past_and_future',
      source: 'campaign_form',
      textVersion: 'uk-gift-aid-v1',
      mailingAddress: {
        addressStreet1: '11 Cathedral Road',
        addressCity: 'Cardiff',
        addressState: 'Cardiff',
        addressPostcode: 'CF11 9HA',
        addressCountry: 'GB',
      },
    },
    {
      email: 'amelia.reed@example.org',
      declarationStatus: 'insufficient',
      declarationDate: '2026-03-24',
      coverageScope: 'past_and_future',
      source: 'campaign_form',
      textVersion: 'uk-gift-aid-v1',
      statusReason: 'declaration_insufficient',
      mailingAddress: {
        addressStreet1: '6 Willow Court',
        addressCity: 'Bristol',
        addressState: 'Bristol',
        addressPostcode: '',
        addressCountry: 'GB',
      },
    },
    {
      email: 'olivia.walker@example.org',
      firstName: 'Olivia',
      lastName: 'Walker',
      declarationStatus: 'none',
      mailingAddress: {
        addressStreet1: '53 Market Street',
        addressCity: 'Exeter',
        addressState: 'Devon',
        addressPostcode: 'EX4 3LQ',
        addressCountry: 'GB',
      },
    },
  ],
  existingGiftUpdates: [
    {
      externalId: 'demo-esp-weekend-tom-01',
      donorEmail: 'tom.weaver@example.org',
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      inDraft: true,
    },
    {
      externalId: 'demo-esp-weekend-nadia-01',
      donorEmail: 'nadia.hussain@example.org',
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      inDraft: true,
    },
    {
      externalId: 'demo-esp-weekend-george-01',
      donorEmail: 'george.lewis@example.org',
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      inDraft: true,
    },
    {
      externalId: 'demo-esp-weekend-george-02',
      donorEmail: 'george.lewis@example.org',
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      inDraft: true,
    },
    {
      externalId: 'demo-esp-weekend-priya-01',
      donorEmail: 'priya.shah@example.org',
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      inDraft: true,
    },
    {
      externalId: 'demo-esp-weekend-amelia-01',
      donorEmail: 'amelia.reed@example.org',
      giftAidStatus: 'needs_review',
      giftAidReasonCode: 'declaration_insufficient',
      inDraft: true,
    },
  ],
  newGifts: [
    {
      name: 'Charlotte Pembroke - End Sewage Pollution leadership gift',
      donorEmail: 'charlotte.pembroke@example.org',
      amount: 350,
      paymentMethod: 'bank_transfer',
      giftDate: '2026-03-27',
      externalId: 'demo-ga-charlotte-01',
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      inDraft: true,
    },
    {
      name: 'Maya Green - End Sewage Pollution weekend gift',
      donorEmail: 'maya.green@example.org',
      amount: 42,
      paymentMethod: 'card',
      giftDate: '2026-03-29',
      externalId: 'demo-ga-maya-01',
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      inDraft: true,
    },
    {
      name: 'Harper Wells - End Sewage Pollution weekend gift',
      donorEmail: 'harper.wells@example.org',
      amount: 95,
      paymentMethod: 'card',
      giftDate: '2026-03-29',
      externalId: 'demo-ga-harper-01',
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      inDraft: true,
    },
    {
      name: 'Daniel Morris - End Sewage Pollution campaign gift',
      donorEmail: 'daniel.morris@example.org',
      amount: 110,
      paymentMethod: 'direct_debit',
      giftDate: '2026-03-30',
      externalId: 'demo-ga-daniel-01',
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      inDraft: true,
    },
    {
      name: 'Olivia Walker - End Sewage Pollution weekend gift',
      donorEmail: 'olivia.walker@example.org',
      amount: 85,
      paymentMethod: 'card',
      giftDate: '2026-03-29',
      externalId: 'demo-ga-olivia-01',
      giftAidStatus: 'needs_review',
      giftAidReasonCode: 'no_declaration_on_file',
      inDraft: false,
    },
    {
      name: 'Olivia Walker - End Sewage Pollution follow-up gift',
      donorEmail: 'olivia.walker@example.org',
      amount: 35,
      paymentMethod: 'card',
      giftDate: '2026-03-30',
      externalId: 'demo-ga-olivia-02',
      giftAidStatus: 'needs_review',
      giftAidReasonCode: 'no_declaration_on_file',
      inDraft: false,
    },
  ],
};

const COUNTS = {
  people: envInt('SEED_PEOPLE_COUNT', 220),
  households: envInt('SEED_HOUSEHOLDS_COUNT', 60),
  companies: envInt('SEED_COMPANIES_COUNT', 40),
  appeals: envInt('SEED_APPEALS_COUNT', 6),
  snapshots: envInt('SEED_SNAPSHOTS_COUNT', 12),
  recurringAgreements: envInt('SEED_RECURRING_COUNT', 15),
  gifts: envInt('SEED_GIFT_COUNT', 300),
  giftStaging: envInt('SEED_BASE_GIFT_STAGING_COUNT', 40),
  opportunities: envInt('SEED_OPPORTUNITIES_COUNT', 25),
  giftPayouts: envInt('SEED_PAYOUT_COUNT', 10),
};

const BATCH_FIXTURE_COUNTS = {
  cleanSmall: envInt('SEED_CLEAN_BATCH_COUNT', 10),
  mixedReview: envInt('SEED_MIXED_BATCH_COUNT', 16),
};

const BASE_STAGING_STATUS_TEMPLATE = [
  ...Array(8).fill('processed'),
  ...Array(12).fill('pending'),
  ...Array(10).fill('ready_for_process'),
  ...Array(3).fill('dedupe_review'),
  ...Array(2).fill('duplicate_blocked'),
  ...Array(3).fill('validation_failed'),
  ...Array(2).fill('process_failed'),
];

const CURRENCY_MIX = [
  { code: 'GBP', weight: 100 },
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
    } catch {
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

async function createCoreRecord({ baseUrl, endpoint, payload, limiter }) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };
  return requestJson({
    method: 'POST',
    url: `${baseUrl}/${endpoint}`,
    body: payload,
    headers,
    limiter,
  });
}

async function updateCoreRecord({ baseUrl, endpoint, id, payload, limiter }) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };
  return requestJson({
    method: 'PATCH',
    url: `${baseUrl}/${endpoint}/${encodeURIComponent(id)}`,
    body: payload,
    headers,
    limiter,
  });
}

async function fetchCoreRecords({ baseUrl, endpoint, limiter, limit = 500 }) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };
  const url = new URL(`${baseUrl}/${endpoint}`);
  url.searchParams.set('limit', String(limit));
  const response = await requestJson({
    method: 'GET',
    url: url.toString(),
    headers,
    limiter,
  });
  const items = response?.data?.[endpoint];
  return Array.isArray(items) ? items : [];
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

async function createSolicitationSnapshot(payload, limiter, baseUrl) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };
  return requestJson({
    method: 'POST',
    url: `${baseUrl}/solicitationSnapshots`,
    body: payload,
    headers,
    limiter,
  });
}

async function updateAppeal(appealId, payload, limiter, baseUrl) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  };
  return requestJson({
    method: 'PATCH',
    url: `${baseUrl}/appeals/${encodeURIComponent(appealId)}`,
    body: payload,
    headers,
    limiter,
  });
}

function buildAppealRollup(seedIndex) {
  const goalAmountValue = randomInt(35000, 220000);
  const progress = [0.18, 0.32, 0.47, 0.63, 0.81, 1.08][seedIndex % 6];
  const raisedAmountValue = Math.round(goalAmountValue * progress);
  const giftCount = randomInt(40, 420);
  const donorCount = Math.max(18, giftCount - randomInt(4, 60));
  const responseRate = Number.parseFloat((randomInt(12, 185) / 1000).toFixed(3));
  const costPerPound = Number.parseFloat((randomInt(8, 72) / 100).toFixed(2));
  const lastGiftAt = formatDate(randomDateInRange(new Date('2025-11-01'), END_DATE));

  return {
    raisedAmount: buildAmount(raisedAmountValue, 'GBP'),
    giftCount,
    donorCount,
    responseRate,
    costPerPound,
    lastGiftAt,
  };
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

function extractCoreCreateRecord(response, objectName) {
  const singular = response?.data?.[objectName];
  if (singular && typeof singular === 'object') {
    return singular;
  }

  const createKey = `create${objectName.charAt(0).toUpperCase()}${objectName.slice(1)}`;
  const created = response?.data?.[createKey];
  if (created && typeof created === 'object') {
    return created;
  }

  return undefined;
}

function primaryEmailOf(person) {
  const email = person?.emails?.primaryEmail;
  return typeof email === 'string' && email.trim().length > 0 ? email.trim().toLowerCase() : undefined;
}

function sumAmountMicros(gifts) {
  return gifts.reduce((sum, gift) => sum + toMicros(gift.amount ?? 0), 0);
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
  for (let i = 0; i < count; i += 1) {
    const opportunityType = i % 2 === 0 ? 'grant' : 'major_gift';
    const currency = pickCurrency();
    const amountValue = randomInt(1000, 20000);
    opportunities.push({
      name: `Seed Opportunity ${i + 1}`,
      // Keep demo opportunities on the live-safe default stage until we
      // intentionally realign this seed script with the current CRM pipeline.
      stage: 'NEW',
      opportunityType,
      amount: buildAmount(amountValue, currency),
      closeDate: formatDate(randomSeasonalDate()),
      companyId: randomChoice(companyIds),
      pointOfContactId: randomChoice(personIds),
    });
  }
  return opportunities;
}

function buildRecurringAgreements(count, personIds, fundIds = []) {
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
    const startDate = randomDateInRange(new Date('2024-07-01'), new Date('2026-02-15'));
    const nextExpectedAt =
      status === 'active'
        ? formatDate(addDays(new Date('2026-03-01'), randomInt(0, 45)))
        : formatDate(addDays(new Date('2026-01-01'), randomInt(0, 45)));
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
      defaultFundId: fundIds.length > 0 && Math.random() < 0.6 ? randomChoice(fundIds) : undefined,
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
      depositDate: formatDate(addDays(new Date('2025-12-01'), i * 7)),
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
    return randomDateInRange(new Date('2024-07-01'), new Date('2025-06-30'));
  }
  if (profile?.type === 'new') {
    return randomDateInRange(new Date('2026-01-01'), END_DATE);
  }
  return randomSeasonalDate();
}

function buildGifts(
  count,
  donorIds,
  companyIds,
  appealIds,
  fundIds,
  opportunityIds,
  recurringIds,
  payoutIds,
  donorProfiles,
  highValueDonors,
) {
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
    const fundId = Math.random() < 0.65 && fundIds.length > 0 ? randomChoice(fundIds) : undefined;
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
      fundId,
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

function buildStagingPayloads(count, donorIds, appealIds, fundIds, recurringIds, payoutIds, companyIds) {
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
      fundId: Math.random() < 0.65 && fundIds.length > 0 ? randomChoice(fundIds) : undefined,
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

    const shouldBeRecurring = Math.random() < 0.2 && recurringIds.length > 0;
    if (shouldBeRecurring) {
      base.recurringAgreementId = randomChoice(recurringIds);
      base.giftIntent = 'recurring';
    }

    if (!shouldBeRecurring && Math.random() < 0.03) {
      base.giftIntent = 'grant';
      base.organizationName = randomChoice(companyNames);
      delete base.donorId;
      delete base.donorFirstName;
      delete base.donorLastName;
      delete base.donorEmail;
      delete base.recurringAgreementId;
      if (Math.random() < 0.3) {
        base.companyId = randomChoice(companyIds);
      }
    }

    staging.push(base);
  }
  return staging;
}

async function seedGiftAidDemoData({
  baseUrl,
  limiter,
  fundId,
  appealId,
  personIdsByEmail,
  existingGiftIdByExternalId,
}) {
  const declarationIdByEmail = new Map();

  for (const donor of GIFT_AID_DEMO.donors) {
    const personId = personIdsByEmail.get(donor.email);
    if (!personId) {
      throw new Error(`Missing Gift Aid demo donor ${donor.email}`);
    }

    await updateCoreRecord({
      baseUrl,
      endpoint: 'people',
      id: personId,
      payload: {
        mailingAddress: donor.mailingAddress,
      },
      limiter,
    });

    if (donor.declarationStatus === 'none') {
      continue;
    }

    const response = await createCoreRecord({
      baseUrl,
      endpoint: 'giftAidDeclarations',
      payload: {
        personId,
        status: donor.declarationStatus,
        statusReason: donor.statusReason,
        declarationDate: donor.declarationDate,
        coverageScope: donor.coverageScope,
        source: donor.source,
        textVersion: donor.textVersion,
        notes: `Gift Aid walkthrough fixture for ${donor.email}`,
      },
      limiter,
    });

    const declarationId = extractCoreCreateRecord(response, 'giftAidDeclaration')?.id;
    if (!declarationId) {
      throw new Error(`Failed to create Gift Aid declaration for ${donor.email}`);
    }
    declarationIdByEmail.set(donor.email, declarationId);
  }

  const batchResponse = await createCoreRecord({
    baseUrl,
    endpoint: 'giftAidClaimBatches',
    payload: {
      status: 'draft',
      periodLabel: GIFT_AID_DEMO.draftBatch.periodLabel,
      giftCount: 0,
      totalAmount: buildAmount(0, 'GBP'),
      hasBlockingIssues: false,
      blockingIssueCount: 0,
      notes: GIFT_AID_DEMO.draftBatch.notes,
    },
    limiter,
  });
  const claimBatchId = extractCoreCreateRecord(batchResponse, 'giftAidClaimBatch')?.id;
  if (!claimBatchId) {
    throw new Error('Failed to create Gift Aid draft claim batch');
  }

  const evaluatedAt = '2026-03-30T09:30:00.000Z';

  for (const gift of GIFT_AID_DEMO.existingGiftUpdates) {
    const giftId = existingGiftIdByExternalId.get(gift.externalId);
    if (!giftId) {
      throw new Error(`Missing existing demo gift ${gift.externalId}`);
    }
    await updateCoreRecord({
      baseUrl,
      endpoint: 'gifts',
      id: giftId,
      payload: {
        giftAidStatus: gift.giftAidStatus,
        giftAidReasonCode: gift.giftAidReasonCode,
        giftAidDecisionSource: 'system',
        giftAidDeclarationId: declarationIdByEmail.get(gift.donorEmail),
        giftAidClaimBatchId: gift.inDraft ? claimBatchId : undefined,
        giftAidLastEvaluatedAt: evaluatedAt,
      },
      limiter,
    });
  }

  const createdGiftAidGifts = await batchCreate({
    baseUrl,
    endpoint: 'gifts',
    items: GIFT_AID_DEMO.newGifts.map((gift) => {
      const donorId = personIdsByEmail.get(gift.donorEmail);
      if (!donorId) {
        throw new Error(`Missing Gift Aid gift donor ${gift.donorEmail}`);
      }
      return {
        name: gift.name,
        donorId,
        appealId: appealId,
        fundId: fundId,
        amount: buildAmount(gift.amount, 'GBP'),
        paymentMethod: gift.paymentMethod,
        intakeSource: 'portal',
        giftDate: gift.giftDate,
        externalId: gift.externalId,
        giftAidStatus: gift.giftAidStatus,
        giftAidReasonCode: gift.giftAidReasonCode,
        giftAidDecisionSource: 'system',
        giftAidDeclarationId: declarationIdByEmail.get(gift.donorEmail),
        giftAidClaimBatchId: gift.inDraft ? claimBatchId : undefined,
        giftAidLastEvaluatedAt: evaluatedAt,
      };
    }),
    limiter,
    label: 'Gifts',
  });

  const inDraftGifts = [
    ...GIFT_AID_DEMO.existingGiftUpdates.filter((gift) => gift.inDraft).map((gift) => ({
      amount: DEMO_CAMPAIGN.reconciliation.gifts.find(
        (candidate) => candidate.externalId === gift.externalId,
      )?.amount.amountMicros
        ? DEMO_CAMPAIGN.reconciliation.gifts.find(
            (candidate) => candidate.externalId === gift.externalId,
          ).amount.amountMicros / 1_000_000
        : 0,
      status: gift.giftAidStatus,
    })),
    ...GIFT_AID_DEMO.newGifts
      .filter((gift) => gift.inDraft)
      .map((gift) => ({ amount: gift.amount, status: gift.giftAidStatus })),
  ];

  await updateCoreRecord({
    baseUrl,
    endpoint: 'giftAidClaimBatches',
    id: claimBatchId,
    payload: {
      giftCount: inDraftGifts.length,
      totalAmount: buildAmount(sumAmountMicros(inDraftGifts.map((gift) => ({ amount: gift.amount }))) / 1_000_000, 'GBP'),
      hasBlockingIssues: inDraftGifts.some((gift) => gift.status !== 'claimable'),
      blockingIssueCount: inDraftGifts.filter((gift) => gift.status !== 'claimable').length,
    },
    limiter,
  });

  return {
    claimBatchId,
    declarationCount: declarationIdByEmail.size,
    createdGiftCount: createdGiftAidGifts.length,
  };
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
    delete payload.companyId;
    delete payload.organizationName;
    delete payload.recurringAgreementId;
    counts.missingRecurring += 1;
  }
  if (counts.missingCompany < 2) {
    payload.giftIntent = 'grant';
    payload.organizationName = randomChoice(companyNames);
    delete payload.recurringAgreementId;
    delete payload.companyId;
    delete payload.donorId;
    delete payload.donorFirstName;
    delete payload.donorLastName;
    delete payload.donorEmail;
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

  if (SEED_ONLY === 'opportunities') {
    console.log('Seeding opportunities only...');
    const [people, companies] = await Promise.all([
      fetchCoreRecords({ baseUrl: coreBase, endpoint: 'people', limiter: coreLimiter }),
      fetchCoreRecords({ baseUrl: coreBase, endpoint: 'companies', limiter: coreLimiter }),
    ]);
    const personIds = people.map((person) => person?.id).filter((id) => typeof id === 'string');
    const companyIds = companies.map((company) => company?.id).filter((id) => typeof id === 'string');
    requireNonEmptyIds('people', personIds, 1);
    requireNonEmptyIds('companies', companyIds, 1);

    console.log('Creating opportunities...');
    const opportunitiesCreated = await batchCreate({
      baseUrl: coreBase,
      endpoint: 'opportunities',
      items: buildOpportunities(COUNTS.opportunities, companyIds, personIds),
      limiter: coreLimiter,
      label: 'Opportunities',
    });

    console.log('Opportunity seed complete.');
    console.log(`- Opportunities created: ${opportunitiesCreated.length}`);
    return;
  }

  console.log('Creating funds...');
  const fundsCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'funds',
    items: FUNDS,
    limiter: coreLimiter,
    label: 'Funds',
  });
  const fundIds = fundsCreated.map((fund) => fund.id);
  requireNonEmptyIds('funds', fundIds, 1);
  const fundIdByName = new Map(fundsCreated.map((fund) => [fund.name, fund.id]));
  const cleanRiversFundId = fundIdByName.get(DEMO_CAMPAIGN.fundName);
  if (!cleanRiversFundId) {
    throw new Error(`Missing demo fund "${DEMO_CAMPAIGN.fundName}" after fund seeding`);
  }

  console.log('Creating appeals...');
  const baselineAppeals = APPEALS.map((appeal) => ({
    ...appeal,
    defaultFundId: Math.random() < 0.55 ? randomChoice(fundIds) : undefined,
  }));
  const appealsCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'appeals',
    items: baselineAppeals,
    limiter: coreLimiter,
    label: 'Appeals',
  });
  const demoAppeals = [
    {
      ...DEMO_CAMPAIGN.priorAppeal,
      rollups: undefined,
      snapshots: undefined,
      defaultFundId: cleanRiversFundId,
    },
    {
      ...DEMO_CAMPAIGN.activeAppeal,
      rollups: undefined,
      snapshots: undefined,
      defaultFundId: cleanRiversFundId,
    },
  ];
  const demoAppealsCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'appeals',
    items: demoAppeals,
    limiter: coreLimiter,
    label: 'Appeals',
  });
  const allAppealsCreated = [...appealsCreated, ...demoAppealsCreated];
  const appealIds = allAppealsCreated.map((appeal) => appeal.id);
  requireNonEmptyIds('appeals', appealIds, 1);
  const appealIdByName = new Map(allAppealsCreated.map((appeal) => [appeal.name, appeal.id]));
  const priorRiversAppealId = appealIdByName.get(DEMO_CAMPAIGN.priorAppeal.name);
  const activeDemoAppealId = appealIdByName.get(DEMO_CAMPAIGN.activeAppeal.name);
  if (!priorRiversAppealId || !activeDemoAppealId) {
    throw new Error('Failed to create demo appeals for the campaign overlay');
  }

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
  snapshotItems.push(
    ...DEMO_CAMPAIGN.priorAppeal.snapshots.map((snapshot, index) => ({
      name: `Seed Demo Snapshot ${index + 1} - ${DEMO_CAMPAIGN.priorAppeal.name}`,
      appealId: priorRiversAppealId,
      ...snapshot,
    })),
    ...DEMO_CAMPAIGN.activeAppeal.snapshots.map((snapshot, index) => ({
      name: `Seed Demo Snapshot ${index + 1} - ${DEMO_CAMPAIGN.activeAppeal.name}`,
      appealId: activeDemoAppealId,
      ...snapshot,
    })),
  );
  for (const snapshot of snapshotItems) {
    await createSolicitationSnapshot(snapshot, coreLimiter, coreBase);
  }

  console.log('Applying baseline appeal rollups...');
  for (const [index, appeal] of appealsCreated.entries()) {
    if (!appeal?.id) {
      continue;
    }
    await updateAppeal(appeal.id, buildAppealRollup(index), coreLimiter, coreBase);
  }

  console.log('Applying demo appeal rollups...');
  await updateAppeal(priorRiversAppealId, DEMO_CAMPAIGN.priorAppeal.rollups, coreLimiter, coreBase);
  await updateAppeal(activeDemoAppealId, DEMO_CAMPAIGN.activeAppeal.rollups, coreLimiter, coreBase);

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

  console.log('Creating demo donor context...');
  const demoHouseholdsCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'households',
    items: [DEMO_CAMPAIGN.household],
    limiter: coreLimiter,
    label: 'Households',
  });
  let demoHouseholdId = demoHouseholdsCreated[0]?.id;
  if (!demoHouseholdId) {
    const existingHouseholds = await fetchCoreRecords({
      baseUrl: coreBase,
      endpoint: 'households',
      limiter: coreLimiter,
      limit: 2000,
    });
    demoHouseholdId = existingHouseholds.find(
      (household) => household?.name === DEMO_CAMPAIGN.household.name,
    )?.id;
  }
  if (!demoHouseholdId) {
    throw new Error('Failed to create the Pembroke demo household');
  }

  const additionalGiftAidPeople = GIFT_AID_DEMO.donors
    .filter((donor) => donor.firstName && donor.lastName)
    .map((donor) => ({
      firstName: donor.firstName,
      lastName: donor.lastName,
      email: donor.email,
    }));
  const demoNamedPeople = [
    ...DEMO_CAMPAIGN.supporters,
    ...DEMO_CAMPAIGN.reconciliationDonors,
    ...additionalGiftAidPeople,
  ];
  const demoPersonSeedConfigs = [
    {
      logicalEmail: DEMO_CAMPAIGN.donor.email,
      payload: {
        name: {
          firstName: DEMO_CAMPAIGN.donor.firstName,
          lastName: DEMO_CAMPAIGN.donor.lastName,
        },
        emails: {
          primaryEmail: DEMO_CAMPAIGN.donor.email,
        },
        mailingAddress: DEMO_CAMPAIGN.household.mailingAddress,
        householdId: demoHouseholdId,
      },
    },
    ...demoNamedPeople.map((person) => ({
      logicalEmail: person.email,
      payload: {
        name: {
          firstName: person.firstName,
          lastName: person.lastName,
        },
        emails: {
          primaryEmail: person.email,
        },
        mailingAddress: randomAddress(),
      },
    })),
  ];
  const demoPeopleCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'people',
    items: demoPersonSeedConfigs.map((config) => config.payload),
    limiter: coreLimiter,
    label: 'People',
  });
  const demoPeopleByEmail = new Map();
  for (const person of demoPeopleCreated) {
    const email = primaryEmailOf(person);
    if (email && person?.id) {
      demoPeopleByEmail.set(email, person.id);
    }
  }
  const missingDemoEmails = [
    DEMO_CAMPAIGN.donor.email,
    ...demoNamedPeople.map((person) => person.email),
  ].filter((email) => !demoPeopleByEmail.has(email.toLowerCase()));
  if (missingDemoEmails.length > 0) {
    const existingPeople = await fetchCoreRecords({
      baseUrl: coreBase,
      endpoint: 'people',
      limiter: coreLimiter,
      limit: 5000,
    });
    for (const person of existingPeople) {
      const email = primaryEmailOf(person);
      if (email && missingDemoEmails.includes(email)) {
        demoPeopleByEmail.set(email, person.id);
      }
    }
  }
  if (missingDemoEmails.length > 0) {
    for (const email of missingDemoEmails) {
      if (demoPeopleByEmail.has(email)) {
        continue;
      }
      const config = demoPersonSeedConfigs.find(
        (candidate) => candidate.logicalEmail.toLowerCase() === email,
      );
      if (!config) {
        continue;
      }
      const [localPart, domainPart] = email.split('@');
      const fallbackSuffix = `seed-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const fallbackResponse = await batchCreate({
        baseUrl: coreBase,
        endpoint: 'people',
        items: [
          {
            ...config.payload,
            emails: {
              primaryEmail: `${localPart}+${fallbackSuffix}@${domainPart}`,
            },
          },
        ],
        limiter: coreLimiter,
        label: 'People',
      });
      const fallbackId = fallbackResponse[0]?.id;
      if (fallbackId) {
        demoPeopleByEmail.set(email, fallbackId);
      }
    }
  }

  const charlottePembrokeId = demoPeopleByEmail.get(
    DEMO_CAMPAIGN.donor.email.toLowerCase(),
  );
  if (!charlottePembrokeId) {
    throw new Error('Failed to create Charlotte Pembroke for the demo campaign');
  }
  await updateCoreRecord({
    baseUrl: coreBase,
    endpoint: 'people',
    id: charlottePembrokeId,
    payload: {
      mailingAddress: DEMO_CAMPAIGN.household.mailingAddress,
      householdId: demoHouseholdId,
    },
    limiter: coreLimiter,
  });

  const demoPersonIdsByEmail = new Map([
    [DEMO_CAMPAIGN.donor.email, charlottePembrokeId],
  ]);
  demoNamedPeople.forEach((person) => {
    const personId = demoPeopleByEmail.get(person.email.toLowerCase());
    if (personId) {
      demoPersonIdsByEmail.set(person.email, personId);
    }
  });
  const demoSupporterIds = new Map();
  DEMO_CAMPAIGN.supporters.forEach((supporter) => {
    const createdId = demoPersonIdsByEmail.get(supporter.email);
    if (createdId) {
      demoSupporterIds.set(supporter.email, createdId);
    }
  });
  for (const id of demoPersonIdsByEmail.values()) {
    personIds.push(id);
  }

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
  await requestJson({
    method: 'PATCH',
    url: `${coreBase}/households/${demoHouseholdId}`,
    body: { primaryContactId: charlottePembrokeId },
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    limiter: coreLimiter,
  });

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
  const recurringAgreements = buildRecurringAgreements(COUNTS.recurringAgreements, personIds, fundIds);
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

  console.log('Creating deterministic payout fixtures...');
  const demoPayoutsCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'giftPayouts',
    items: DEMO_CAMPAIGN.reconciliation.payouts.map(({ key: _key, ...payload }) => payload),
    limiter: coreLimiter,
    label: 'GiftPayouts',
  });
  const demoPayoutIdByReference = new Map(
    demoPayoutsCreated.map((payout) => [payout.payoutReference, payout.id]),
  );
  const demoPayoutIdByKey = new Map();
  DEMO_CAMPAIGN.reconciliation.payouts.forEach((payout) => {
    const payoutId = demoPayoutIdByReference.get(payout.payoutReference);
    if (!payoutId) {
      throw new Error(`Failed to create demo payout ${payout.payoutReference}`);
    }
    demoPayoutIdByKey.set(payout.key, payoutId);
    payoutIds.push(payoutId);
  });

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
    fundIds,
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

  console.log('Creating deterministic campaign gifts...');
  const demoReconciliationGifts = DEMO_CAMPAIGN.reconciliation.gifts.map((gift) => {
    const donorId = demoPersonIdsByEmail.get(gift.donorEmail);
    if (!donorId) {
      throw new Error(`Missing demo donor ${gift.donorEmail} for reconciliation fixture`);
    }
    const payoutId = demoPayoutIdByKey.get(gift.payoutKey);
    if (!payoutId) {
      throw new Error(`Missing demo payout ${gift.payoutKey} for reconciliation fixture`);
    }
    return {
      name: gift.name,
      donorId,
      appealId: activeDemoAppealId,
      fundId: cleanRiversFundId,
      giftPayoutId: payoutId,
      amount: gift.amount,
      paymentMethod: gift.paymentMethod,
      intakeSource: gift.intakeSource,
      giftDate: gift.giftDate,
      externalId: gift.externalId,
    };
  });
  const demoCampaignGifts = [
    {
      name: 'Charlotte Pembroke - Save Our Rivers 2024',
      donorId: charlottePembrokeId,
      appealId: priorRiversAppealId,
      fundId: cleanRiversFundId,
      amount: buildAmount(2500, 'GBP'),
      paymentMethod: 'bank_transfer',
      intakeSource: 'manual_ui',
      giftDate: '2024-11-22',
      externalId: 'demo-charlotte-rivers-2024',
    },
    {
      name: 'Charlotte Pembroke - River Recovery Leadership Gift',
      donorId: charlottePembrokeId,
      appealId: priorRiversAppealId,
      fundId: cleanRiversFundId,
      amount: buildAmount(1500, 'GBP'),
      paymentMethod: 'cheque',
      intakeSource: 'manual_ui',
      giftDate: '2025-04-14',
      externalId: 'demo-charlotte-river-recovery-2025',
    },
    {
      name: 'Tom Weaver - Save Our Rivers 2024',
      donorId: demoSupporterIds.get('tom.weaver@example.org'),
      appealId: priorRiversAppealId,
      fundId: cleanRiversFundId,
      amount: buildAmount(750, 'GBP'),
      paymentMethod: 'card',
      intakeSource: 'portal',
      giftDate: '2024-10-18',
      externalId: 'demo-tom-rivers-2024',
    },
    {
      name: 'Nadia Hussain - Save Our Rivers 2024',
      donorId: demoSupporterIds.get('nadia.hussain@example.org'),
      appealId: priorRiversAppealId,
      fundId: cleanRiversFundId,
      amount: buildAmount(420, 'GBP'),
      paymentMethod: 'direct_debit',
      intakeSource: 'portal',
      giftDate: '2024-11-03',
      externalId: 'demo-nadia-rivers-2024',
    },
    ...demoReconciliationGifts,
  ];
  const demoCampaignGiftsCreated = await batchCreate({
    baseUrl: coreBase,
    endpoint: 'gifts',
    items: demoCampaignGifts,
    limiter: coreLimiter,
    label: 'Gifts',
  });
  const demoGiftIdByExternalId = new Map(
    demoCampaignGiftsCreated.map((gift) => [gift.externalId, gift.id]),
  );

  console.log('Creating Gift Aid walkthrough fixtures...');
  const giftAidSeedSummary = await seedGiftAidDemoData({
    baseUrl: coreBase,
    limiter: coreLimiter,
    fundId: cleanRiversFundId,
    appealId: activeDemoAppealId,
    personIdsByEmail: demoPersonIdsByEmail,
    existingGiftIdByExternalId: demoGiftIdByExternalId,
  });

  const stagingResults = [];
  if (COUNTS.giftStaging > 0) {
    console.log('Creating gift staging rows via gateway...');
    const stagingPayloads = buildStagingPayloads(
      COUNTS.giftStaging,
      personIds,
      appealIds,
      fundIds,
      recurringIds,
      payoutIds,
      companyIds,
    );

    const stagingStatuses = Array.from(
      { length: COUNTS.giftStaging },
      (_, index) => BASE_STAGING_STATUS_TEMPLATE[index] || 'pending',
    );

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
        delete payload.companyId;
        delete payload.organizationName;
        delete payload.recurringAgreementId;
        missingRecurringCount += 1;
      }
      if (allowBlockers && missingCompanyCount < 2) {
        payload.giftIntent = 'grant';
        payload.organizationName = randomChoice(companyNames);
        delete payload.recurringAgreementId;
        delete payload.companyId;
        delete payload.donorId;
        delete payload.donorFirstName;
        delete payload.donorLastName;
        delete payload.donorEmail;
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
    requireNonEmptyIds(
      'gift staging rows',
      createdStagingIds,
      Math.max(1, Math.floor(COUNTS.giftStaging * 0.8)),
    );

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
  } else {
    console.log('Skipping base gift staging rows (SEED_BASE_GIFT_STAGING_COUNT=0).');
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
    fundIds,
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
    fundIds,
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

  console.log('Creating deterministic weekend response batch...');
  const weekendBatchResponse = await createGiftBatch(
    {
      name: DEMO_CAMPAIGN.weekendBatch.name,
      source: DEMO_CAMPAIGN.weekendBatch.source,
      status: DEMO_CAMPAIGN.weekendBatch.status,
      expectedCount: DEMO_CAMPAIGN.weekendBatch.expectedCount,
      notes: DEMO_CAMPAIGN.weekendBatch.notes,
    },
    gatewayLimiter,
    gatewayBase,
  );
  const weekendBatchId = weekendBatchResponse?.data?.createGiftBatch?.id;
  if (!weekendBatchId) {
    throw new Error('Failed to create the demo weekend response batch');
  }
  const pendingWeekendPayoutId = demoPayoutIdByKey.get('stripePending');
  if (!pendingWeekendPayoutId) {
    throw new Error('Failed to resolve the pending weekend payout for reconciliation fixtures');
  }

  const weekendRepresentativeRows = DEMO_CAMPAIGN.weekendBatch.representativeRows.map((row) => ({
    ...row,
    payload: {
      ...row.payload,
      donorId:
        row.payload.donorEmail && demoSupporterIds.has(row.payload.donorEmail)
          ? demoSupporterIds.get(row.payload.donorEmail)
          : undefined,
      fundId: cleanRiversFundId,
      appealId: activeDemoAppealId,
      giftBatchId: weekendBatchId,
      giftPayoutId:
        row.status === 'needs_review' ||
        row.status === 'validation_failed' ||
        row.status === 'process_failed'
          ? pendingWeekendPayoutId
          : undefined,
    },
  }));

  const remainingWeekendRows =
    DEMO_CAMPAIGN.weekendBatch.expectedCount - weekendRepresentativeRows.length;
  const weekendFillerPayloads = buildStagingPayloads(
    remainingWeekendRows,
    personIds,
    [activeDemoAppealId],
    [cleanRiversFundId],
    recurringIds,
    payoutIds,
    companyIds,
  ).map((payload, index) => ({
    ...payload,
    intakeSource: 'portal',
    giftBatchId: weekendBatchId,
    appealId: activeDemoAppealId,
    fundId: cleanRiversFundId,
    externalId:
      payload.externalId ?? `esp-weekend-filler-${String(index + 1).padStart(3, '0')}`,
    sourceFingerprint:
      payload.sourceFingerprint ??
      `esp-weekend-filler-${String(index + 1).padStart(3, '0')}`,
  }));

  const weekendFillerStatuses = [
    ...Array(22).fill('ready_for_process'),
    ...Array(10).fill('pending'),
    ...Array(4).fill('needs_review'),
    ...Array(2).fill('duplicate_blocked'),
    ...Array(3).fill('validation_failed'),
    ...Array(2).fill('process_failed'),
    ...Array(2).fill('cancelled'),
  ];

  const weekendRows = [
    ...weekendRepresentativeRows,
    ...weekendFillerPayloads.map((payload, index) => ({
      label: `Filler ${index + 1}`,
      status: weekendFillerStatuses[index] ?? 'pending',
      payload,
    })),
  ];
  const weekendBatchRows = [];

  for (const [index, row] of weekendRows.entries()) {
    const payload = { ...row.payload };
    if (
      payload.donorEmail &&
      payload.donorId &&
      payload.donorEmail !== DEMO_CAMPAIGN.donor.email
    ) {
      delete payload.donorFirstName;
      delete payload.donorLastName;
    }
    const result = await createStagingRow(payload, gatewayLimiter, gatewayBase);
    const stagingId = extractCreatedId(
      result,
      `weekend batch row ${index + 1} (${row.label})`,
    );
    weekendBatchRows.push({ id: stagingId, label: row.label, status: row.status });

    const statusUpdate = { giftBatchId: weekendBatchId };
    if (row.status === 'ready_for_process') {
      statusUpdate.processingStatus = 'ready_for_process';
      statusUpdate.validationStatus = 'passed';
      statusUpdate.dedupeStatus = 'passed';
    } else if (row.status === 'needs_review') {
      statusUpdate.processingStatus = 'pending';
      statusUpdate.dedupeStatus = 'needs_review';
    } else if (row.status === 'duplicate_blocked') {
      statusUpdate.processingStatus = 'pending';
      statusUpdate.dedupeStatus = 'needs_review';
      statusUpdate.errorDetail = 'Possible duplicate of an existing donation; review before processing.';
    } else if (row.status === 'validation_failed') {
      statusUpdate.processingStatus = 'pending';
      statusUpdate.validationStatus = 'failed';
    } else if (row.status === 'process_failed') {
      statusUpdate.processingStatus = 'process_failed';
      statusUpdate.errorDetail = 'Gateway processing failed for this donation; retry after review.';
    } else if (row.status === 'cancelled') {
      statusUpdate.processingStatus = 'cancelled';
    } else {
      statusUpdate.processingStatus = 'pending';
    }

    await updateStagingStatus(stagingId, statusUpdate, gatewayLimiter, gatewayBase);
  }

  console.log('Seed data complete.');
  console.log('Seed summary:');
  console.log(`- Funds created: ${fundIds.length}`);
  console.log(`- Demo fund: ${DEMO_CAMPAIGN.fundName} (${cleanRiversFundId})`);
  console.log(`- Demo appeal: ${DEMO_CAMPAIGN.activeAppeal.name} (${activeDemoAppealId})`);
  console.log(`- Prior rivers appeal: ${DEMO_CAMPAIGN.priorAppeal.name} (${priorRiversAppealId})`);
  console.log(`- Demo donor: ${DEMO_CAMPAIGN.donor.firstName} ${DEMO_CAMPAIGN.donor.lastName} (${charlottePembrokeId})`);
  console.log(
    `- Gift Aid draft claim: ${giftAidSeedSummary.claimBatchId} declarations=${giftAidSeedSummary.declarationCount} new gifts=${giftAidSeedSummary.createdGiftCount}`,
  );
  console.log(`- Base staged rows created: ${stagingResults.length}`);
  console.log(`- Gift batch fixture (clean): ${cleanBatchId} rows=${cleanBatchRows.length}`);
  console.log(`- Gift batch fixture (mixed): ${mixedBatchId} rows=${mixedBatchRows.length}`);
  console.log(`- Demo batch: ${DEMO_CAMPAIGN.weekendBatch.name} (${weekendBatchId}) rows=${weekendBatchRows.length}`);
  for (const payout of DEMO_CAMPAIGN.reconciliation.payouts) {
    console.log(`- Demo payout: ${payout.payoutReference} (${demoPayoutIdByKey.get(payout.key)}) status=${payout.status}`);
  }
  console.log('- Gift batches are intentionally left unprocessed in v1; use UI "Process batch" to run.');
}

main().catch((error) => {
  console.error('Seed script failed:', error);
  process.exit(1);
});
