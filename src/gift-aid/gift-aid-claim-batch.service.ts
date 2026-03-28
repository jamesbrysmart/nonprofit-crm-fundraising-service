import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { URLSearchParams } from 'url';
import { stringifyQueryValue } from '../common/query-string.utils';
import { NormalizedGiftCreatePayload } from '../gift/gift.types';
import { TwentyApiService } from '../twenty/twenty-api.service';

type GiftAidClaimBatchRecord = {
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
};

type GiftRecord = {
  id: string;
  amount?: {
    amountMicros?: number;
    currencyCode?: string;
  };
  giftAidStatus?: string;
  giftAidClaimBatchId?: string;
  giftAidClaimBatch?: {
    id?: string;
  };
};

@Injectable()
export class GiftAidClaimBatchService {
  private readonly logContext = GiftAidClaimBatchService.name;
  private readonly logger = new Logger(GiftAidClaimBatchService.name);

  constructor(private readonly twentyApiService: TwentyApiService) {}

  async attachGiftToCurrentDraftIfClaimable(
    giftId: string,
    payload: NormalizedGiftCreatePayload,
  ): Promise<void> {
    if (
      !giftId ||
      payload.giftAidStatus !== 'claimable' ||
      this.normalizeString(payload.giftAidClaimBatchId)
    ) {
      return;
    }

    const currentDraft = await this.getOrCreateCurrentDraftBatch();
    const existingBatchId = await this.getExistingClaimBatchId(giftId);
    if (existingBatchId) {
      if (existingBatchId !== currentDraft.id) {
        this.logger.warn(
          `Gift ${giftId} is already linked to claim batch ${existingBatchId}; skipping automatic draft attachment`,
        );
      }
      await this.refreshDraftBatchSummary(currentDraft.id);
      return;
    }

    await this.attachGiftToBatch(giftId, currentDraft.id);
    await this.refreshDraftBatchSummary(currentDraft.id);
  }

  async getCurrentDraftBatch(): Promise<GiftAidClaimBatchRecord | undefined> {
    const drafts = await this.listDraftBatches();
    if (drafts.length > 1) {
      this.logger.warn(
        `Found multiple draft Gift Aid claim batches; using the first match`,
      );
    }

    return drafts[0];
  }

  async getOrCreateCurrentDraftBatch(): Promise<GiftAidClaimBatchRecord> {
    const existingDraft = await this.getCurrentDraftBatch();
    if (existingDraft?.id) {
      return existingDraft;
    }

    const response = await this.twentyApiService.request(
      'POST',
      '/giftAidClaimBatches',
      {
        status: 'draft',
        giftCount: 0,
        totalAmount: {
          amountMicros: 0,
          currencyCode: 'GBP',
        },
      },
      this.logContext,
    );

    const created = extractCreatedClaimBatch(response);
    if (!created?.id) {
      throw new Error('Failed to create current Gift Aid draft claim batch');
    }
    return created;
  }

  async refreshDraftBatchSummary(batchId: string): Promise<void> {
    const gifts = await this.listGiftsForBatch(batchId);
    const { giftCount, totalAmount, hasBlockingIssues, blockingIssueCount } =
      this.computeSummary(gifts);

    await this.twentyApiService.request(
      'PATCH',
      `/giftAidClaimBatches/${encodeURIComponent(batchId)}`,
      {
        giftCount,
        totalAmount,
        hasBlockingIssues,
        blockingIssueCount,
      },
      this.logContext,
    );
  }

  async refreshRelatedDraftBatchSummaries(
    batchIds: Iterable<string | undefined>,
  ): Promise<void> {
    const uniqueBatchIds = new Set<string>();
    for (const batchId of batchIds) {
      const normalized = this.normalizeString(batchId);
      if (normalized) {
        uniqueBatchIds.add(normalized);
      }
    }

    for (const batchId of uniqueBatchIds) {
      const batch = await this.getBatchById(batchId);
      if (this.normalizeString(batch?.status) === 'draft') {
        await this.refreshDraftBatchSummary(batchId);
      }
    }
  }

  async submitBatch(batchId: string): Promise<{
    submittedBatch: GiftAidClaimBatchRecord;
    nextDraftBatch: GiftAidClaimBatchRecord;
  }> {
    const normalizedBatchId = this.normalizeString(batchId);
    if (!normalizedBatchId) {
      throw new BadRequestException('batchId is required');
    }

    const existingBatch = await this.getBatchById(normalizedBatchId);
    if (!existingBatch?.id) {
      throw new BadRequestException('Gift Aid claim batch not found');
    }

    if (this.normalizeString(existingBatch.status) !== 'draft') {
      throw new ConflictException('Only draft Gift Aid claim batches can be submitted');
    }

    await this.refreshDraftBatchSummary(normalizedBatchId);
    const refreshedBatch = await this.getBatchById(normalizedBatchId);
    if (refreshedBatch?.hasBlockingIssues) {
      throw new ConflictException(
        'Gift Aid claim batch cannot be submitted while blocking issues remain',
      );
    }

    const submittedAt = new Date().toISOString();
    await this.twentyApiService.request(
      'PATCH',
      `/giftAidClaimBatches/${encodeURIComponent(normalizedBatchId)}`,
      {
        status: 'submitted',
        submittedAt,
      },
      this.logContext,
    );

    const submittedBatch = await this.getBatchById(normalizedBatchId);
    if (!submittedBatch?.id) {
      throw new Error('Failed to reload submitted Gift Aid claim batch');
    }

    const nextDraftBatch = await this.getOrCreateCurrentDraftBatch();
    return {
      submittedBatch,
      nextDraftBatch,
    };
  }

  async isSubmittedBatch(batchId: string | undefined): Promise<boolean> {
    const normalizedBatchId = this.normalizeString(batchId);
    if (!normalizedBatchId) {
      return false;
    }

    const batch = await this.getBatchById(normalizedBatchId);
    return this.normalizeString(batch?.status) === 'submitted';
  }

  private async attachGiftToBatch(giftId: string, batchId: string): Promise<void> {
    await this.twentyApiService.request(
      'PATCH',
      `/gifts/${encodeURIComponent(giftId)}`,
      {
        giftAidClaimBatchId: batchId,
      },
      this.logContext,
    );
  }

  private async listDraftBatches(): Promise<GiftAidClaimBatchRecord[]> {
    const path = this.buildPath('/giftAidClaimBatches', {
      limit: 10,
      filter: 'status[eq]:"draft"',
    });
    const response = await this.twentyApiService.request(
      'GET',
      path,
      undefined,
      this.logContext,
    );
    return extractClaimBatchRecords(response);
  }

  private async getBatchById(
    batchId: string,
  ): Promise<GiftAidClaimBatchRecord | undefined> {
    const response = await this.twentyApiService.request(
      'GET',
      `/giftAidClaimBatches/${encodeURIComponent(batchId)}`,
      undefined,
      this.logContext,
    );
    return extractClaimBatchRecord(response);
  }

  private async listGiftsForBatch(batchId: string): Promise<GiftRecord[]> {
    const path = this.buildPath('/gifts', {
      limit: 500,
      filter: `giftAidClaimBatch.id[eq]:\"${batchId}\"`,
    });
    const response = await this.twentyApiService.request(
      'GET',
      path,
      undefined,
      this.logContext,
    );
    return extractGiftRecords(response);
  }

  private async getExistingClaimBatchId(giftId: string): Promise<string | undefined> {
    const response = await this.twentyApiService.request(
      'GET',
      `/gifts/${encodeURIComponent(giftId)}`,
      undefined,
      this.logContext,
    );
    const gift = extractGiftRecord(response);
    return this.normalizeString(
      gift?.giftAidClaimBatchId ?? extractGiftClaimBatchId(gift),
    );
  }

  private computeSummary(gifts: GiftRecord[]): {
    giftCount: number;
    totalAmount: { amountMicros: number; currencyCode: string };
    hasBlockingIssues: boolean;
    blockingIssueCount: number;
  } {
    let amountMicros = 0;
    let currencyCode = 'GBP';
    let blockingIssueCount = 0;

    for (const gift of gifts) {
      const giftAmountMicros = gift.amount?.amountMicros;
      if (typeof giftAmountMicros === 'number' && Number.isFinite(giftAmountMicros)) {
        amountMicros += Math.round(giftAmountMicros);
      }

      const giftCurrencyCode = this.normalizeString(gift.amount?.currencyCode);
      if (giftCurrencyCode) {
        currencyCode = giftCurrencyCode;
      }

      if (gift.giftAidStatus !== 'claimable') {
        blockingIssueCount += 1;
      }
    }

    return {
      giftCount: gifts.length,
      totalAmount: {
        amountMicros,
        currencyCode,
      },
      hasBlockingIssues: blockingIssueCount > 0,
      blockingIssueCount,
    };
  }

  private buildPath(basePath: string, query: Record<string, unknown>): string {
    if (!query || Object.keys(query).length === 0) {
      return basePath;
    }

    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) {
        continue;
      }

      if (Array.isArray(value)) {
        for (const entry of value) {
          if (entry !== undefined && entry !== null) {
            params.append(key, stringifyQueryValue(entry));
          }
        }
        continue;
      }

      params.append(key, stringifyQueryValue(value));
    }

    const serialized = params.toString();
    if (!serialized) {
      return basePath;
    }

    return `${basePath}?${serialized}`;
  }

  private normalizeString(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const extractClaimBatchRecords = (response: unknown): GiftAidClaimBatchRecord[] => {
  if (!isPlainObject(response) || !isPlainObject(response.data)) {
    return [];
  }

  const batches = response.data.giftAidClaimBatches;
  if (!Array.isArray(batches)) {
    return [];
  }

  return batches.filter(
    (batch): batch is GiftAidClaimBatchRecord =>
      isPlainObject(batch) && typeof batch.id === 'string',
  );
};

const extractCreatedClaimBatch = (
  response: unknown,
): GiftAidClaimBatchRecord | undefined => {
  if (!isPlainObject(response) || !isPlainObject(response.data)) {
    return undefined;
  }

  const created = response.data.createGiftAidClaimBatch;
  if (!isPlainObject(created) || typeof created.id !== 'string') {
    return undefined;
  }

  return created as GiftAidClaimBatchRecord;
};

const extractClaimBatchRecord = (
  response: unknown,
): GiftAidClaimBatchRecord | undefined => {
  if (!isPlainObject(response) || !isPlainObject(response.data)) {
    return undefined;
  }

  const batch = response.data.giftAidClaimBatch;
  if (!isPlainObject(batch) || typeof batch.id !== 'string') {
    return undefined;
  }

  return batch as GiftAidClaimBatchRecord;
};

const extractGiftRecords = (response: unknown): GiftRecord[] => {
  if (!isPlainObject(response) || !isPlainObject(response.data)) {
    return [];
  }

  const gifts = response.data.gifts;
  if (!Array.isArray(gifts)) {
    return [];
  }

  return gifts.filter(
    (gift): gift is GiftRecord =>
      isPlainObject(gift) && typeof gift.id === 'string',
  );
};

const extractGiftRecord = (response: unknown): GiftRecord | undefined => {
  if (!isPlainObject(response) || !isPlainObject(response.data)) {
    return undefined;
  }

  const gift = response.data.gift;
  if (!isPlainObject(gift) || typeof gift.id !== 'string') {
    return undefined;
  }

  return gift as GiftRecord;
};

const extractGiftClaimBatchId = (gift: GiftRecord | undefined): string | undefined => {
  if (!gift || !isPlainObject(gift)) {
    return undefined;
  }

  const relation = gift.giftAidClaimBatch;
  if (!isPlainObject(relation) || typeof relation.id !== 'string') {
    return undefined;
  }

  return relation.id;
};
