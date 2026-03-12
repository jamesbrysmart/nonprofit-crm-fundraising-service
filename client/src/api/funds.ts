import { fetchJson } from '../api-shared/http';

export interface FetchFundsParams {
  limit?: number;
  cursor?: string;
  sort?: string;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export interface FundRecord {
  id: string;
  name?: string;
  code?: string | null;
  description?: string | null;
  isActive?: boolean | null;
}

const toFundRecord = (value: unknown): FundRecord | undefined => {
  if (!isPlainObject(value) || typeof value.id !== 'string') {
    return undefined;
  }

  return {
    id: value.id,
    name: typeof value.name === 'string' ? value.name : undefined,
    code: typeof value.code === 'string' ? value.code : null,
    description: typeof value.description === 'string' ? value.description : null,
    isActive: typeof value.isActive === 'boolean' ? value.isActive : null,
  };
};

export async function fetchFunds(params: FetchFundsParams = {}): Promise<FundRecord[]> {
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

  const json = await fetchJson<{
    data?: { funds?: unknown[] };
  }>('/api/fundraising/funds', { params: queryParams });

  const funds: FundRecord[] = [];

  for (const entry of json.data?.funds ?? []) {
    const record = toFundRecord(entry);
    if (record) {
      funds.push(record);
    }
  }

  return funds;
}

export interface FundCreateRequest {
  name: string;
  code?: string;
  description?: string;
  isActive?: boolean | null;
}

export type FundUpdateRequest = Partial<FundCreateRequest>;

export async function createFund(payload: FundCreateRequest): Promise<string> {
  const json = await fetchJson<{
    data?: { createFund?: { id?: string } };
  }>('/api/fundraising/funds', {
    method: 'POST',
    body: payload,
  });

  const id = json.data?.createFund?.id;
  if (!id) {
    throw new Error('Twenty did not return a fund id');
  }
  return id;
}

export async function updateFund(
  fundId: string,
  payload: FundUpdateRequest,
): Promise<void> {
  await fetchJson(`/api/fundraising/funds/${encodeURIComponent(fundId)}`, {
    method: 'PATCH',
    body: payload,
  });
}
