import { fetchJson } from '../api-shared/http';
import type { MoneyValue } from './gifts';

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const toMoneyValue = (value: unknown): MoneyValue | undefined => {
  if (!isPlainObject(value)) {
    return undefined;
  }

  const currencyRaw = value.currencyCode ?? value.currency;
  const currency =
    typeof currencyRaw === 'string' && currencyRaw.trim().length > 0
      ? currencyRaw.trim().toUpperCase()
      : undefined;

  const amountMicrosRaw = value.amountMicros;
  if (typeof amountMicrosRaw === 'number' && Number.isFinite(amountMicrosRaw)) {
    return {
      value: Number.parseFloat((amountMicrosRaw / 1_000_000).toFixed(2)),
      currencyCode: currency,
    };
  }

  const valueRaw = value.value;
  const numeric =
    typeof valueRaw === 'number'
      ? valueRaw
      : typeof valueRaw === 'string'
        ? Number.parseFloat(valueRaw)
        : undefined;

  if (numeric === undefined || Number.isNaN(numeric)) {
    return undefined;
  }

  return {
    value: Number.parseFloat(numeric.toFixed(2)),
    currencyCode: currency,
  };
};

const toNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number.parseFloat(value);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
};

export interface GiftBatchRecord {
  id: string;
  name?: string;
  source?: string | null;
  status?: string | null;
  trustPosture?: string | null;
  expectedCount?: number | null;
  expectedAmount?: MoneyValue | null;
  totalCount?: number | null;
  processedCount?: number | null;
  totalAmount?: MoneyValue | null;
  processedAmount?: MoneyValue | null;
  notes?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

const toGiftBatchRecord = (value: unknown): GiftBatchRecord | undefined => {
  if (!isPlainObject(value) || typeof value.id !== 'string') {
    return undefined;
  }

  return {
    id: value.id,
    name: typeof value.name === 'string' ? value.name : undefined,
    source: typeof value.source === 'string' ? value.source : null,
    status: typeof value.status === 'string' ? value.status : null,
    trustPosture: typeof value.trustPosture === 'string' ? value.trustPosture : null,
    expectedCount: toNumber(value.expectedCount) ?? null,
    expectedAmount: toMoneyValue(value.expectedAmount) ?? null,
    totalCount: toNumber(value.totalCount) ?? null,
    processedCount: toNumber(value.processedCount) ?? null,
    totalAmount: toMoneyValue(value.totalAmount) ?? null,
    processedAmount: toMoneyValue(value.processedAmount) ?? null,
    notes: typeof value.notes === 'string' ? value.notes : null,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : null,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null,
  };
};

export interface FetchGiftBatchesParams {
  limit?: number;
  cursor?: string;
  sort?: string;
  search?: string;
  statuses?: string[];
  sources?: string[];
  filter?: string;
}

export async function fetchGiftBatches(
  params: FetchGiftBatchesParams = {},
): Promise<GiftBatchRecord[]> {
  const queryParams: Record<string, unknown> = {};

  if (typeof params.limit === 'number' && Number.isFinite(params.limit)) {
    queryParams.limit = Math.max(1, params.limit);
  }
  if (typeof params.cursor === 'string' && params.cursor.trim().length > 0) {
    queryParams.cursor = params.cursor.trim();
  }
  if (typeof params.sort === 'string' && params.sort.trim().length > 0) {
    queryParams.sort = params.sort.trim();
  }
  if (typeof params.search === 'string' && params.search.trim().length > 0) {
    queryParams.search = params.search.trim();
  }
  if (Array.isArray(params.statuses) && params.statuses.length > 0) {
    queryParams.statuses = params.statuses;
  }
  if (Array.isArray(params.sources) && params.sources.length > 0) {
    queryParams.sources = params.sources;
  }
  if (typeof params.filter === 'string' && params.filter.trim().length > 0) {
    queryParams.filter = params.filter.trim();
  }

  const json = await fetchJson<{
    data?: { giftBatches?: unknown[] };
  }>('/api/fundraising/gift-batches', { params: queryParams });

  const records: GiftBatchRecord[] = [];
  for (const entry of json.data?.giftBatches ?? []) {
    const record = toGiftBatchRecord(entry);
    if (record) {
      records.push(record);
    }
  }
  return records;
}

export async function fetchGiftBatchesByIds(
  batchIds: string[],
): Promise<GiftBatchRecord[]> {
  const normalizedIds = Array.from(
    new Set(
      (batchIds ?? [])
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter((id) => id.length > 0),
    ),
  );

  if (normalizedIds.length === 0) {
    return [];
  }

  const filter = `id[in]:[${normalizedIds
    .map((id) => JSON.stringify(id))
    .join(',')}]`;

  return fetchGiftBatches({
    limit: Math.max(1, normalizedIds.length),
    filter,
  });
}

export async function fetchGiftBatchById(batchId: string): Promise<GiftBatchRecord | null> {
  const json = await fetchJson<{
    data?: { giftBatch?: unknown };
  }>(`/api/fundraising/gift-batches/${encodeURIComponent(batchId)}`);

  const record = toGiftBatchRecord(json.data?.giftBatch);
  return record ?? null;
}

export interface MoneyInput {
  value: number;
  currencyCode?: string;
}

export interface GiftBatchCreateRequest {
  name: string;
  source?: string;
  status?: string;
  trustPosture?: string;
  expectedCount?: number | null;
  expectedAmount?: MoneyInput | null;
  notes?: string;
}

export type GiftBatchUpdateRequest = Partial<GiftBatchCreateRequest> & {
  totalCount?: number | null;
  processedCount?: number | null;
  totalAmount?: MoneyInput | null;
  processedAmount?: MoneyInput | null;
};

const serializeMoneyInput = (input: MoneyInput | undefined | null) => {
  if (!input) {
    return undefined;
  }
  const currency =
    typeof input.currencyCode === 'string' && input.currencyCode.trim().length > 0
      ? input.currencyCode.trim().toUpperCase()
      : 'GBP';
  return {
    value: Number.parseFloat(input.value.toFixed(2)),
    currencyCode: currency,
  };
};

export async function createGiftBatch(payload: GiftBatchCreateRequest): Promise<string> {
  const json = await fetchJson<{
    data?: { createGiftBatch?: { id?: string } };
  }>('/api/fundraising/gift-batches', {
    method: 'POST',
    body: {
      ...payload,
      expectedAmount: serializeMoneyInput(payload.expectedAmount ?? undefined),
    },
  });

  const id = json.data?.createGiftBatch?.id;
  if (!id) {
    throw new Error('Twenty did not return a gift batch id');
  }
  return id;
}

export async function updateGiftBatch(
  batchId: string,
  payload: GiftBatchUpdateRequest,
): Promise<void> {
  await fetchJson(`/api/fundraising/gift-batches/${encodeURIComponent(batchId)}`, {
    method: 'PATCH',
    body: {
      ...payload,
      expectedAmount: serializeMoneyInput(payload.expectedAmount ?? undefined),
      totalAmount: serializeMoneyInput(payload.totalAmount ?? undefined),
      processedAmount: serializeMoneyInput(payload.processedAmount ?? undefined),
    },
  });
}

export type GiftBatchProcessRunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'completed_with_errors'
  | 'failed';

export type GiftBatchDonorMatchRunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'completed_with_errors'
  | 'failed';

export type GiftBatchProcessOutcomeKind = 'processed' | 'deferred' | 'error';

export interface GiftBatchProcessOutcome {
  stagingId: string;
  kind: GiftBatchProcessOutcomeKind;
  reason?: string;
}

export interface GiftBatchProcessRunSnapshot {
  runId: string;
  batchId: string;
  status: GiftBatchProcessRunStatus;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  progress: {
    totalCandidates: number;
    attempted: number;
    processed: number;
    deferred: number;
    errors: number;
    remaining: number;
  };
  outcomes: GiftBatchProcessOutcome[];
}

export type GiftBatchDonorMatchOutcomeStatus =
  | 'already_resolved'
  | 'auto_linked'
  | 'partial_match_review'
  | 'no_match'
  | 'insufficient_identity'
  | 'error'
  | 'created_donor';

export interface GiftBatchDonorMatchOutcome {
  stagingId: string;
  status: GiftBatchDonorMatchOutcomeStatus;
  reason?: string;
  matchedDonorId?: string;
  candidateDonorIds?: string[];
}

export interface GiftBatchDonorMatchRunSnapshot {
  runId: string;
  batchId: string;
  status: GiftBatchDonorMatchRunStatus;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  progress: {
    totalCandidates: number;
    attempted: number;
    resolved: number;
    reviewRequired: number;
    noMatch: number;
    insufficientIdentity: number;
    errors: number;
    remaining: number;
  };
  outcomes: GiftBatchDonorMatchOutcome[];
}

const toProcessOutcome = (value: unknown): GiftBatchProcessOutcome | undefined => {
  if (!isPlainObject(value) || typeof value.stagingId !== 'string') {
    return undefined;
  }
  const kindRaw = value.kind;
  if (kindRaw !== 'processed' && kindRaw !== 'deferred' && kindRaw !== 'error') {
    return undefined;
  }
  return {
    stagingId: value.stagingId,
    kind: kindRaw,
    reason: typeof value.reason === 'string' ? value.reason : undefined,
  };
};

const toProcessRunSnapshot = (
  value: unknown,
): GiftBatchProcessRunSnapshot | undefined => {
  if (!isPlainObject(value)) {
    return undefined;
  }
  if (typeof value.runId !== 'string' || typeof value.batchId !== 'string') {
    return undefined;
  }

  const status = value.status;
  if (
    status !== 'queued' &&
    status !== 'running' &&
    status !== 'completed' &&
    status !== 'completed_with_errors' &&
    status !== 'failed'
  ) {
    return undefined;
  }

  const progressRaw = value.progress;
  if (!isPlainObject(progressRaw)) {
    return undefined;
  }

  const progress = {
    totalCandidates: toNumber(progressRaw.totalCandidates) ?? 0,
    attempted: toNumber(progressRaw.attempted) ?? 0,
    processed: toNumber(progressRaw.processed) ?? 0,
    deferred: toNumber(progressRaw.deferred) ?? 0,
    errors: toNumber(progressRaw.errors) ?? 0,
    remaining: toNumber(progressRaw.remaining) ?? 0,
  };

  const outcomes = Array.isArray(value.outcomes)
    ? value.outcomes
        .map((entry) => toProcessOutcome(entry))
        .filter((entry): entry is GiftBatchProcessOutcome => Boolean(entry))
    : [];

  return {
    runId: value.runId,
    batchId: value.batchId,
    status,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
    startedAt: typeof value.startedAt === 'string' ? value.startedAt : undefined,
    finishedAt: typeof value.finishedAt === 'string' ? value.finishedAt : undefined,
    progress,
    outcomes,
  };
};

const toDonorMatchOutcome = (
  value: unknown,
): GiftBatchDonorMatchOutcome | undefined => {
  if (!isPlainObject(value) || typeof value.stagingId !== 'string') {
    return undefined;
  }
  const statusRaw = value.status;
  if (
    statusRaw !== 'already_resolved' &&
    statusRaw !== 'auto_linked' &&
    statusRaw !== 'partial_match_review' &&
    statusRaw !== 'no_match' &&
    statusRaw !== 'insufficient_identity' &&
    statusRaw !== 'error' &&
    statusRaw !== 'created_donor'
  ) {
    return undefined;
  }
  const candidateDonorIds = Array.isArray(value.candidateDonorIds)
    ? value.candidateDonorIds.filter((entry): entry is string => typeof entry === 'string')
    : undefined;

  return {
    stagingId: value.stagingId,
    status: statusRaw,
    reason: typeof value.reason === 'string' ? value.reason : undefined,
    matchedDonorId:
      typeof value.matchedDonorId === 'string' ? value.matchedDonorId : undefined,
    candidateDonorIds:
      candidateDonorIds && candidateDonorIds.length > 0 ? candidateDonorIds : undefined,
  };
};

const toDonorMatchRunSnapshot = (
  value: unknown,
): GiftBatchDonorMatchRunSnapshot | undefined => {
  if (!isPlainObject(value)) {
    return undefined;
  }
  if (typeof value.runId !== 'string' || typeof value.batchId !== 'string') {
    return undefined;
  }

  const status = value.status;
  if (
    status !== 'queued' &&
    status !== 'running' &&
    status !== 'completed' &&
    status !== 'completed_with_errors' &&
    status !== 'failed'
  ) {
    return undefined;
  }

  const progressRaw = value.progress;
  if (!isPlainObject(progressRaw)) {
    return undefined;
  }

  const outcomes = Array.isArray(value.outcomes)
    ? value.outcomes
        .map((entry) => toDonorMatchOutcome(entry))
        .filter((entry): entry is GiftBatchDonorMatchOutcome => Boolean(entry))
    : [];

  return {
    runId: value.runId,
    batchId: value.batchId,
    status,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
    startedAt: typeof value.startedAt === 'string' ? value.startedAt : undefined,
    finishedAt: typeof value.finishedAt === 'string' ? value.finishedAt : undefined,
    progress: {
      totalCandidates: toNumber(progressRaw.totalCandidates) ?? 0,
      attempted: toNumber(progressRaw.attempted) ?? 0,
      resolved: toNumber(progressRaw.resolved) ?? 0,
      reviewRequired: toNumber(progressRaw.reviewRequired) ?? 0,
      noMatch: toNumber(progressRaw.noMatch) ?? 0,
      insufficientIdentity: toNumber(progressRaw.insufficientIdentity) ?? 0,
      errors: toNumber(progressRaw.errors) ?? 0,
      remaining: toNumber(progressRaw.remaining) ?? 0,
    },
    outcomes,
  };
};

export interface StartGiftBatchProcessRunRequest {
  maxRows?: number;
}

export interface StartGiftBatchDonorMatchRunRequest {
  maxRows?: number;
}

export async function startGiftBatchProcessRun(
  batchId: string,
  payload: StartGiftBatchProcessRunRequest = {},
): Promise<GiftBatchProcessRunSnapshot> {
  const response = await fetchJson<unknown>(
    `/api/fundraising/gift-batches/${encodeURIComponent(batchId)}/process`,
    {
      method: 'POST',
      body: payload,
    },
  );
  const snapshot = toProcessRunSnapshot(response);
  if (!snapshot) {
    throw new Error('Invalid batch process run response');
  }
  return snapshot;
}

export async function fetchGiftBatchProcessRun(
  batchId: string,
  runId: string,
): Promise<GiftBatchProcessRunSnapshot> {
  const response = await fetchJson<unknown>(
    `/api/fundraising/gift-batches/${encodeURIComponent(batchId)}/process/${encodeURIComponent(runId)}`,
  );
  const snapshot = toProcessRunSnapshot(response);
  if (!snapshot) {
    throw new Error('Invalid batch process run status response');
  }
  return snapshot;
}

export async function startGiftBatchDonorMatchRun(
  batchId: string,
  payload: StartGiftBatchDonorMatchRunRequest = {},
): Promise<GiftBatchDonorMatchRunSnapshot> {
  const response = await fetchJson<unknown>(
    `/api/fundraising/gift-batches/${encodeURIComponent(batchId)}/donor-match`,
    {
      method: 'POST',
      body: payload,
    },
  );
  const snapshot = toDonorMatchRunSnapshot(response);
  if (!snapshot) {
    throw new Error('Invalid batch donor-match run response');
  }
  return snapshot;
}

export async function fetchGiftBatchDonorMatchRun(
  batchId: string,
  runId: string,
): Promise<GiftBatchDonorMatchRunSnapshot> {
  const response = await fetchJson<unknown>(
    `/api/fundraising/gift-batches/${encodeURIComponent(batchId)}/donor-match/${encodeURIComponent(runId)}`,
  );
  const snapshot = toDonorMatchRunSnapshot(response);
  if (!snapshot) {
    throw new Error('Invalid batch donor-match run status response');
  }
  return snapshot;
}
