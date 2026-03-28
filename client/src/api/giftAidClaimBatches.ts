import { fetchJson } from '../api-shared/http';

export interface GiftAidClaimBatchRecord {
  id: string;
  status?: string;
  periodLabel?: string;
  submittedAt?: string;
  giftCount?: number;
  hasBlockingIssues?: boolean;
  blockingIssueCount?: number;
  totalAmount?: {
    amountMicros?: number;
    currencyCode?: string;
  };
}

export interface CurrentGiftAidClaimBatchResponse {
  data: {
    giftAidClaimBatch: GiftAidClaimBatchRecord | null;
  };
}

export interface SubmitGiftAidClaimBatchResponse {
  data: {
    submittedBatch: GiftAidClaimBatchRecord;
    nextDraftBatch: GiftAidClaimBatchRecord;
  };
}

export async function fetchCurrentGiftAidClaimBatch(): Promise<CurrentGiftAidClaimBatchResponse> {
  return fetchJson<CurrentGiftAidClaimBatchResponse>(
    '/api/fundraising/gift-aid-claim-batches/current-draft',
  );
}

export async function submitGiftAidClaimBatch(
  batchId: string,
): Promise<SubmitGiftAidClaimBatchResponse> {
  return fetchJson<SubmitGiftAidClaimBatchResponse>(
    `/api/fundraising/gift-aid-claim-batches/${encodeURIComponent(batchId.trim())}/submit`,
    {
      method: 'POST',
    },
  );
}
