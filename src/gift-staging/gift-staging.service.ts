import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { ConfigService } from '@nestjs/config';
import { StructuredLoggerService } from '../logging/structured-logger.service';
import { TwentyApiService } from '../twenty/twenty-api.service';
import {
  GiftStagingRecord,
  NormalizedGiftCreatePayload,
} from '../gift/gift.types';
import { validateSync } from 'class-validator';
import { GiftStagingListQueryDto } from './dtos/gift-staging-list.dto';
import { GiftStagingRecordModel } from './domain/staging-record.model';
import { GiftStagingApiClient } from './api-client/gift-staging.api-client';
import { mergePayloadForUpdate } from './utils/payload-merger.util';
import { extractReceiptMeta } from './utils/receipt-extractor.util';
import { mapCreateGiftStagingPayload } from './mappers/domain-to-twenty.mapper';
import { CreateGiftStagingDto } from './dtos/create-gift-staging.dto';
import type { MailingAddress } from '../common/mailing-address.types';

export { GiftStagingRecordModel } from './domain/staging-record.model';

export interface GiftStagingStatusUpdate {
  processingStatus?: string;
  validationStatus?: string;
  dedupeStatus?: string;
  errorDetail?: string | null;
  rawPayload?: string;
  giftBatchId?: string | null;
}

export type GiftStagingPatchInput = Partial<
  GiftStagingUpdateInput &
    GiftStagingStatusUpdate & {
      giftId?: string;
    }
>;

export interface GiftStagingBatchPatchResult {
  requestedCount: number;
  updatedCount: number;
}

export interface GiftStagingBatchUpsertRecordInput {
  id: string;
  updates: GiftStagingPatchInput;
}

export interface GiftStagingBatchUpsertResult {
  requestedCount: number;
  upsertedCount: number;
  upsertedIds: string[];
}

export interface GiftStagingBatchUpsertOptions {
  trustIds?: boolean;
}

interface NormalizedBatchUpsertRecord {
  id: string;
  payload: Record<string, unknown>;
}

export interface GiftStagingUpdateInput {
  donorId?: string | null;
  companyId?: string | null;
  donorFirstName?: string | null;
  donorLastName?: string | null;
  donorEmail?: string | null;
  donorAddress?: MailingAddress | null;
  organizationName?: string | null;
  amountMicros?: number;
  currencyCode?: string | null;
  feeAmountMicros?: number;
  feeCurrencyCode?: string | null;
  giftDate?: string | null;
  expectedAt?: string | null;
  fundId?: string | null;
  appealId?: string | null;
  appealSegmentId?: string | null;
  trackingCodeId?: string | null;
  opportunityId?: string | null;
  giftIntent?: string | null;
  inKindDescription?: string | null;
  isInKind?: boolean;
  estimatedValue?: number | null;
  notes?: string | null;
  giftAidRequested?: boolean;
  giftAidDeclarationCaptured?: boolean | null;
  giftAidDeclarationDate?: string | null;
  giftAidCoverageScope?: string | null;
  giftAidDeclarationSource?: string | null;
  giftAidTextVersion?: string | null;
  giftAidDeclarationId?: string | null;
  processingStatus?: string;
  validationStatus?: string;
  dedupeStatus?: string;
  errorDetail?: string | null;
  giftBatchId?: string | null;
  giftPayoutId?: string | null;
  processingDiagnostics?: Record<string, unknown> | null;
}

export interface GiftStagingListQuery {
  statuses?: string[];
  intakeSources?: string[];
  search?: string;
  cursor?: string;
  limit?: number;
  sort?: string;
  recurringAgreementId?: string;
  giftBatchId?: string;
}

export interface GiftStagingListItem {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  processingStatus?: string;
  validationStatus?: string;
  dedupeStatus?: string;
  errorDetail?: string;
  intakeSource?: string;
  sourceFingerprint?: string;
  externalId?: string;
  giftBatchId?: string;
  autoProcess: boolean;
  amountMicros?: number;
  currencyCode?: string;
  feeAmountMicros?: number;
  feeCurrencyCode?: string;
  giftDate?: string;
  expectedAt?: string;
  paymentMethod?: string;
  giftAidRequested?: boolean;
  giftAidDeclarationCaptured?: boolean;
  giftAidDeclarationDate?: string;
  giftAidCoverageScope?: string;
  giftAidDeclarationSource?: string;
  giftAidTextVersion?: string;
  giftAidDeclarationId?: string;
  donorId?: string;
  companyId?: string;
  donorFirstName?: string;
  donorLastName?: string;
  donorEmail?: string;
  donorAddress?: MailingAddress;
  organizationName?: string;
  fundId?: string;
  appealId?: string;
  appealSegmentId?: string;
  trackingCodeId?: string;
  opportunityId?: string;
  giftIntent?: string;
  isInKind?: boolean;
  inKindDescription?: string;
  estimatedValue?: number;
  provider?: string;
  providerPaymentId?: string;
  providerContext?: Record<string, unknown>;
  recurringAgreementId?: string;
  giftPayoutId?: string;
  rawPayloadAvailable: boolean;
  notes?: string;
  receiptStatus?: string;
  receiptPolicyApplied?: string;
  receiptChannel?: string;
  receiptTemplateVersion?: string;
  receiptError?: string;
  receiptDedupeKey?: string;
  receiptSentAt?: string;
  receiptWarnings?: string[];
  processingDiagnostics?: Record<string, unknown>;
}

export interface GiftStagingListResult {
  data: GiftStagingListItem[];
  meta: {
    nextCursor?: string;
    hasMore: boolean;
  };
}

interface GiftStagingCreateResponse {
  data?: {
    createGiftStaging?: {
      id?: string;
      autoProcess?: boolean;
      processingStatus?: string;
    };
  };
}

@Injectable()
export class GiftStagingService {
  private readonly enabled: boolean;
  private readonly autoProcessDefault: boolean;

  constructor(
    private readonly configService: ConfigService,
    private readonly structuredLogger: StructuredLoggerService,
    private readonly twentyApiService: TwentyApiService,
    private readonly giftStagingApiClient: GiftStagingApiClient,
  ) {
    this.enabled = this.resolveBooleanFlag(
      this.configService.get<string>('FUNDRAISING_ENABLE_GIFT_STAGING'),
      false,
    );
    this.autoProcessDefault = this.resolveBooleanFlag(
      this.configService.get<string>(
        'FUNDRAISING_STAGING_AUTO_PROCESS_DEFAULT',
      ),
      false,
    );
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  resolveAutoProcessIntent(payload: NormalizedGiftCreatePayload): boolean {
    if (typeof payload.autoProcess === 'boolean') {
      return payload.autoProcess;
    }
    return this.autoProcessDefault;
  }

  async stageGift(
    payload: NormalizedGiftCreatePayload,
  ): Promise<GiftStagingRecord | undefined> {
    if (!this.enabled) {
      return undefined;
    }

    const autoProcess = this.resolveAutoProcessIntent(payload);

    const requestBody = mapCreateGiftStagingPayload(payload, autoProcess);
    const dto = plainToInstance(CreateGiftStagingDto, requestBody);
    const errors = validateSync(dto as object, {
      whitelist: true,
      forbidUnknownValues: true,
    });
    if (Array.isArray(errors) && errors.length > 0) {
      const messages = errors.map((error) => {
        const constraints = error.constraints
          ? Object.values(error.constraints).join('; ')
          : undefined;
        return constraints || error.toString();
      });
      this.structuredLogger.warn(
        'Validation failed for gift staging payload',
        {
          event: 'gift_staging_stage_validation_failed',
          errors: messages,
        },
        GiftStagingService.name,
      );
      return undefined;
    }

    try {
      const response = (await this.giftStagingApiClient.create(
        requestBody,
      )) as GiftStagingCreateResponse;

      const created = response?.data?.createGiftStaging;
      const stagingId = created?.id;
      const resolvedAutoProcess =
        typeof created?.autoProcess === 'boolean'
          ? created.autoProcess
          : autoProcess;
      const resolvedProcessingStatus =
        typeof created?.processingStatus === 'string' &&
        created.processingStatus.trim().length > 0
          ? created.processingStatus
          : resolvedAutoProcess
            ? 'processing'
            : 'pending';

      if (!stagingId) {
        this.structuredLogger.warn(
          'Gift staging create response missing id',
          {
            event: 'gift_staging_stage_missing_id',
            autoProcess: resolvedAutoProcess,
          },
          GiftStagingService.name,
        );
        return undefined;
      }

      this.structuredLogger.info(
        'Staged gift payload',
        {
          event: 'gift_staging_stage',
          stagingId,
          autoProcess: resolvedAutoProcess,
          processingStatus: resolvedProcessingStatus,
          source: requestBody.intakeSource,
          externalId: requestBody.externalId,
        },
        GiftStagingService.name,
      );

      return {
        id: stagingId,
        autoProcess: resolvedAutoProcess,
        processingStatus: resolvedProcessingStatus,
        payload,
      };
    } catch (error) {
      this.structuredLogger.warn(
        'Failed to create gift staging record',
        {
          event: 'gift_staging_stage_failed',
          message: error instanceof Error ? error.message : String(error),
        },
        GiftStagingService.name,
      );
      return undefined;
    }
  }

  async getGiftStagingById(
    stagingId: string,
  ): Promise<GiftStagingRecordModel | undefined> {
    if (typeof stagingId !== 'string' || stagingId.trim().length === 0) {
      return undefined;
    }

    try {
      const record = await this.giftStagingApiClient.getById(stagingId);
      const receiptMeta = extractReceiptMeta(record);
      return receiptMeta ? { ...record, ...receiptMeta } : record;
    } catch (error) {
      this.structuredLogger.warn(
        'Failed to fetch gift staging record',
        {
          event: 'gift_staging_get_failed',
          stagingId,
          message: error instanceof Error ? error.message : String(error),
        },
        GiftStagingService.name,
      );
      return undefined;
    }
  }

  async listGiftStaging(
    query: GiftStagingListQuery,
  ): Promise<GiftStagingListResult> {
    if (!this.enabled) {
      return {
        data: [],
        meta: {
          hasMore: false,
        },
      };
    }

    const sanitizedQuery = this.normalizeListQuery(query);

    const path = this.buildPath(
      '/giftStagings',
      this.buildListQueryParams(sanitizedQuery),
    );

    const extracted = await this.giftStagingApiClient.list(path);

    const summaries = extracted.records.map((entity) =>
      this.toListItem(entity),
    );

    return {
      data: summaries,
      meta: {
        nextCursor: extracted.nextCursor,
        hasMore: extracted.hasMore,
      },
    };
  }

  async markProcessed(
    record: GiftStagingRecord | undefined,
    giftId: string,
  ): Promise<void> {
    if (!this.enabled || !record?.id) {
      return;
    }

    await this.markProcessedById(record.id, giftId);
  }

  async markProcessedById(stagingId: string, giftId: string): Promise<boolean> {
    if (
      !this.enabled ||
      typeof stagingId !== 'string' ||
      stagingId.trim().length === 0
    ) {
      return false;
    }

    return this.patchProcessed(stagingId, giftId);
  }

  async updateStatusById(
    stagingId: string,
    updates: GiftStagingStatusUpdate,
  ): Promise<void> {
    if (
      !this.enabled ||
      typeof stagingId !== 'string' ||
      stagingId.trim().length === 0
    ) {
      return;
    }

    await this.patchGiftStagingById(stagingId, {
      processingStatus: updates.processingStatus,
      validationStatus: updates.validationStatus,
      dedupeStatus: updates.dedupeStatus,
      errorDetail: updates.errorDetail,
      rawPayload: updates.rawPayload,
      giftBatchId: updates.giftBatchId,
    });
  }

  async patchGiftStagingById(
    stagingId: string,
    updates: GiftStagingPatchInput,
  ): Promise<void> {
    if (
      !this.enabled ||
      typeof stagingId !== 'string' ||
      stagingId.trim().length === 0
    ) {
      return;
    }

    const payload = this.pruneUndefinedValues({
      ...updates,
    });

    if (Object.keys(payload).length === 0) {
      return;
    }

    await this.giftStagingApiClient.patch(stagingId, payload);
  }

  async patchGiftStagingBatchByIds(
    stagingIds: string[],
    updates: GiftStagingPatchInput,
  ): Promise<GiftStagingBatchPatchResult> {
    if (!this.enabled) {
      return {
        requestedCount: 0,
        updatedCount: 0,
      };
    }

    const normalizedIds = this.normalizeBatchPatchIds(stagingIds);
    if (normalizedIds.length === 0) {
      throw new BadRequestException('stagingIds must include at least one id');
    }

    if (normalizedIds.length > 60) {
      throw new BadRequestException(
        'stagingIds must include at most 60 ids per batch update',
      );
    }

    const payload = this.pruneUndefinedValues({
      ...updates,
    });
    if (Object.keys(payload).length === 0) {
      throw new BadRequestException('batch update payload cannot be empty');
    }

    const filter = `id[in]:[${normalizedIds
      .map((id) => this.quoteFilterString(id))
      .join(',')}]`;
    const path = this.buildPath('/batch/giftStagings', { filter });
    const response = await this.twentyApiService.request(
      'PATCH',
      path,
      payload,
      GiftStagingService.name,
    );

    const body =
      response && typeof response === 'object'
        ? (response as { data?: { updateGiftStagings?: unknown[] } })
        : undefined;
    const updated = Array.isArray(body?.data?.updateGiftStagings)
      ? body.data.updateGiftStagings.length
      : 0;

    return {
      requestedCount: normalizedIds.length,
      updatedCount: updated,
    };
  }

  async upsertGiftStagingBatch(
    records: GiftStagingBatchUpsertRecordInput[],
    allowedIds?: ReadonlySet<string>,
    options: GiftStagingBatchUpsertOptions = {},
  ): Promise<GiftStagingBatchUpsertResult> {
    if (!this.enabled) {
      return {
        requestedCount: 0,
        upsertedCount: 0,
        upsertedIds: [],
      };
    }

    if (!Array.isArray(records) || records.length === 0) {
      throw new BadRequestException('records must include at least one row');
    }

    if (records.length > 60) {
      throw new BadRequestException(
        'records must include at most 60 rows per batch upsert',
      );
    }

    const normalizedRecords = records.map((record) =>
      this.normalizeBatchUpsertRecord(record),
    );
    this.ensureBatchUpsertIdsUnique(normalizedRecords);

    if (allowedIds) {
      for (const record of normalizedRecords) {
        if (!allowedIds.has(record.id)) {
          throw new BadRequestException(
            `record id "${record.id}" is outside allowed id set`,
          );
        }
      }
    }

    if (options.trustIds && !allowedIds) {
      throw new BadRequestException('trustIds mode requires an allowed id set');
    }

    const requestedIds = normalizedRecords.map((record) => record.id);
    if (!options.trustIds) {
      await this.ensureExistingGiftStagingIds(requestedIds);
    }

    const response = await this.twentyApiService.request(
      'POST',
      '/batch/giftStagings?upsert=true',
      normalizedRecords.map((record) => ({
        id: record.id,
        ...record.payload,
      })),
      GiftStagingService.name,
    );

    const upsertedIds = this.extractBatchUpsertIds(response);
    this.ensureBatchUpsertResponseMatches(requestedIds, upsertedIds);

    return {
      requestedCount: requestedIds.length,
      upsertedCount: upsertedIds.length,
      upsertedIds,
    };
  }

  async updateGiftStagingPayload(
    stagingId: string,
    updates: GiftStagingUpdateInput,
  ): Promise<GiftStagingRecordModel | undefined> {
    if (
      !this.enabled ||
      typeof stagingId !== 'string' ||
      stagingId.trim().length === 0
    ) {
      return undefined;
    }

    const existing = await this.getGiftStagingById(stagingId);
    if (!existing) {
      return undefined;
    }

    const mergedPayload = mergePayloadForUpdate(existing, updates);
    const rawPayload = JSON.stringify(mergedPayload);
    const patchBody = this.buildPayloadUpdateBody(
      existing,
      mergedPayload,
      updates,
      rawPayload,
    );

    await this.giftStagingApiClient.patch(stagingId, patchBody);

    this.structuredLogger.info(
      'Updated gift staging payload',
      {
        event: 'gift_staging_payload_updated',
        stagingId,
        donorId: mergedPayload.donorId,
        amountMicros: mergedPayload.amount?.amountMicros,
      },
      GiftStagingService.name,
    );

    return this.getGiftStagingById(stagingId);
  }

  private async patchProcessed(
    stagingId: string,
    giftId: string,
  ): Promise<boolean> {
    try {
      await this.giftStagingApiClient.patch(stagingId, {
        processingStatus: 'processed',
        validationStatus: 'passed',
        dedupeStatus: 'passed',
        giftId,
      });

      this.structuredLogger.info(
        'Gift staging record processed',
        {
          event: 'gift_staging_processed',
          stagingId,
          giftId,
        },
        GiftStagingService.name,
      );
      return true;
    } catch (error) {
      this.structuredLogger.warn(
        'Failed to update gift staging record after processing',
        {
          event: 'gift_staging_process_failed',
          stagingId,
          giftId,
          message: error instanceof Error ? error.message : String(error),
        },
        GiftStagingService.name,
      );
      return false;
    }
  }

  private buildPayloadUpdateBody(
    existing: GiftStagingRecordModel,
    payload: NormalizedGiftCreatePayload,
    updates: GiftStagingUpdateInput,
    rawPayload: string,
  ): Record<string, unknown> {
    const body: Record<string, unknown> = {
      donorId: payload.donorId,
      companyId: payload.companyId,
      donorFirstName: payload.donorFirstName,
      donorLastName: payload.donorLastName,
      donorEmail: payload.donorEmail,
      donorAddress: payload.donorAddress,
      organizationName: payload.organizationName,
      amount: payload.amount,
      feeAmount: payload.feeAmount,
      giftDate: payload.giftDate ?? existing.giftDate,
      expectedAt: payload.expectedAt,
      fundId: payload.fundId,
      appealId: payload.appealId,
      appealSegmentId: payload.appealSegmentId,
      trackingCodeId: payload.trackingCodeId,
      opportunityId: payload.opportunityId,
      giftIntent: payload.giftIntent,
      isInKind:
        updates.isInKind !== undefined
          ? (updates.isInKind ?? undefined)
          : payload.isInKind,
      inKindDescription: payload.inKindDescription,
      estimatedValue: payload.estimatedValue,
      notes: payload.notes,
      giftAidRequested:
        typeof updates.giftAidRequested === 'boolean'
          ? updates.giftAidRequested
          : payload.giftAidRequested,
      giftAidDeclarationCaptured:
        updates.giftAidDeclarationCaptured !== undefined
          ? (updates.giftAidDeclarationCaptured ?? undefined)
          : payload.giftAidDeclarationCaptured,
      giftAidDeclarationDate:
        updates.giftAidDeclarationDate !== undefined
          ? this.normalizeNullableStringForPatch(updates.giftAidDeclarationDate)
          : payload.giftAidDeclarationDate,
      giftAidCoverageScope:
        updates.giftAidCoverageScope !== undefined
          ? this.normalizeNullableStringForPatch(updates.giftAidCoverageScope)
          : payload.giftAidCoverageScope,
      giftAidDeclarationSource:
        updates.giftAidDeclarationSource !== undefined
          ? this.normalizeNullableStringForPatch(
              updates.giftAidDeclarationSource,
            )
          : payload.giftAidDeclarationSource,
      giftAidTextVersion:
        updates.giftAidTextVersion !== undefined
          ? this.normalizeNullableStringForPatch(updates.giftAidTextVersion)
          : payload.giftAidTextVersion,
      giftAidDeclarationId:
        updates.giftAidDeclarationId !== undefined
          ? this.normalizeNullableStringForPatch(updates.giftAidDeclarationId)
          : payload.giftAidDeclarationId,
      giftBatchId:
        updates.giftBatchId !== undefined
          ? this.normalizeNullableStringForPatch(updates.giftBatchId)
          : (payload.giftBatchId ?? existing.giftBatchId),
      processingStatus: updates.processingStatus,
      validationStatus: updates.validationStatus,
      dedupeStatus: updates.dedupeStatus,
      errorDetail: updates.errorDetail,
      processingDiagnostics:
        updates.processingDiagnostics !== undefined
          ? updates.processingDiagnostics
          : payload.processingDiagnostics,
      rawPayload,
    };

    return this.pruneUndefinedValues(body);
  }

  private normalizeNullableStringForPatch(
    value?: string | null,
  ): string | null | undefined {
    if (value === null) {
      return null;
    }
    if (typeof value !== 'string') {
      return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private resolveBooleanFlag(
    value: string | undefined,
    fallback: boolean,
  ): boolean {
    if (typeof value !== 'string') {
      return fallback;
    }

    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) {
      return true;
    }
    if (['0', 'false', 'no', 'off'].includes(normalized)) {
      return false;
    }
    return fallback;
  }

  private pruneUndefinedValues<T extends Record<string, unknown>>(input: T): T {
    const output: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined && value !== '') {
        output[key] = value;
      }
    }
    return output as T;
  }

  private normalizeListQuery(
    query: GiftStagingListQuery,
  ): GiftStagingListQuery {
    const dto = plainToInstance(GiftStagingListQueryDto, query ?? {}, {
      enableImplicitConversion: true,
    });

    return {
      statuses: dto.statuses,
      intakeSources: dto.intakeSources,
      search: dto.search ? dto.search.toLowerCase() : undefined,
      cursor: dto.cursor,
      limit: this.normalizeLimit(dto.limit),
      sort: dto.sort,
      recurringAgreementId: dto.recurringAgreementId,
      giftBatchId: dto.giftBatchId,
    };
  }

  private buildListQueryParams(
    query: GiftStagingListQuery,
  ): Record<string, string> {
    const params: Record<string, string> = {};
    if (query.limit) {
      params.limit = query.limit.toString();
    }
    if (query.cursor) {
      params.starting_after = query.cursor;
    }

    const orderBy = this.buildTwentyOrderBy(query.sort);
    if (orderBy) {
      params.order_by = orderBy;
    }

    const filter = this.buildTwentyFilterQuery(query);
    if (filter) {
      params.filter = filter;
    }

    return params;
  }

  private buildTwentyOrderBy(sort?: string): string | undefined {
    if (!sort) {
      return undefined;
    }

    const [fieldRaw, directionRaw] = sort.split(':');
    const field = fieldRaw?.trim();
    if (!field) {
      return undefined;
    }

    const direction =
      directionRaw === 'asc' ? 'AscNullsFirst' : 'DescNullsLast';

    return `${field}[${direction}]`;
  }

  private buildTwentyFilterQuery(
    query: GiftStagingListQuery,
  ): string | undefined {
    const filters: string[] = [];

    const statusFilter = this.buildInFilter('processingStatus', query.statuses);
    if (statusFilter) {
      filters.push(statusFilter);
    }

    const intakeSourceFilter = this.buildInFilter(
      'intakeSource',
      query.intakeSources,
    );
    if (intakeSourceFilter) {
      filters.push(intakeSourceFilter);
    }

    const recurringAgreementFilter = this.buildEqFilter(
      'recurringAgreementId',
      query.recurringAgreementId,
    );
    if (recurringAgreementFilter) {
      filters.push(recurringAgreementFilter);
    }

    const giftBatchFilter = this.buildEqFilter(
      'giftBatchId',
      query.giftBatchId,
    );
    if (giftBatchFilter) {
      filters.push(giftBatchFilter);
    }

    const searchFilter = this.buildSearchFilter(query.search);
    if (searchFilter) {
      filters.push(searchFilter);
    }

    return filters.length > 0 ? filters.join(',') : undefined;
  }

  private buildEqFilter(field: string, value?: string): string | undefined {
    if (!value) {
      return undefined;
    }
    return `${field}[eq]:${this.quoteFilterString(value)}`;
  }

  private buildInFilter(field: string, values?: string[]): string | undefined {
    if (!Array.isArray(values) || values.length === 0) {
      return undefined;
    }

    const normalizedValues = values
      .map((value) => value.trim())
      .filter((value) => value.length > 0);

    if (normalizedValues.length === 0) {
      return undefined;
    }

    const serializedValues = normalizedValues
      .map((value) => this.quoteFilterString(value))
      .join(',');

    return `${field}[in]:[${serializedValues}]`;
  }

  private buildSearchFilter(search?: string): string | undefined {
    if (!search) {
      return undefined;
    }

    const term = search.trim();
    if (term.length === 0) {
      return undefined;
    }

    const wildcard = this.quoteFilterString(`%${term}%`);
    const searchableFields = [
      'externalId',
      'sourceFingerprint',
      'donorFirstName',
      'donorLastName',
      'donorEmail',
      'organizationName',
    ];

    const predicates = searchableFields.map(
      (field) => `${field}[ilike]:${wildcard}`,
    );

    return `or(${predicates.join(',')})`;
  }

  private quoteFilterString(value: string): string {
    return JSON.stringify(value);
  }

  private normalizeBatchPatchIds(stagingIds: string[]): string[] {
    const unique = new Set<string>();
    for (const id of stagingIds) {
      if (typeof id !== 'string') {
        continue;
      }
      const trimmed = id.trim();
      if (trimmed.length > 0) {
        unique.add(trimmed);
      }
    }
    return Array.from(unique);
  }

  private normalizeBatchUpsertRecord(
    record: GiftStagingBatchUpsertRecordInput,
  ): NormalizedBatchUpsertRecord {
    if (!record || typeof record !== 'object') {
      throw new BadRequestException('each record must be an object');
    }

    const id =
      typeof record.id === 'string' && record.id.trim().length > 0
        ? record.id.trim()
        : undefined;

    if (!id) {
      throw new BadRequestException('each record must include a non-empty id');
    }

    const updates =
      record.updates && typeof record.updates === 'object'
        ? this.pruneUndefinedValues({
            ...record.updates,
          })
        : {};

    if (Object.keys(updates).length === 0) {
      throw new BadRequestException(
        `record "${id}" update payload cannot be empty`,
      );
    }

    return {
      id,
      payload: updates,
    };
  }

  private ensureBatchUpsertIdsUnique(
    records: NormalizedBatchUpsertRecord[],
  ): void {
    const seen = new Set<string>();
    for (const record of records) {
      const id = record.id;
      if (seen.has(id)) {
        throw new BadRequestException(
          `duplicate id "${id}" in batch upsert payload`,
        );
      }
      seen.add(id);
    }
  }

  private async ensureExistingGiftStagingIds(
    stagingIds: string[],
  ): Promise<void> {
    const normalizedIds = this.normalizeBatchPatchIds(stagingIds);
    if (normalizedIds.length === 0) {
      throw new BadRequestException('stagingIds must include at least one id');
    }

    const filter = `id[in]:[${normalizedIds
      .map((id) => this.quoteFilterString(id))
      .join(',')}]`;
    const path = this.buildPath('/giftStagings', {
      limit: normalizedIds.length.toString(),
      filter,
    });
    const listResponse = await this.giftStagingApiClient.list(path);
    const existingIds = new Set(
      listResponse.records.map((record) => record.id),
    );
    const missingIds = normalizedIds.filter((id) => !existingIds.has(id));
    if (missingIds.length > 0) {
      throw new BadRequestException(
        `batch upsert refused: missing gift staging id(s): ${missingIds.join(', ')}`,
      );
    }
  }

  private extractBatchUpsertIds(response: unknown): string[] {
    if (!response || typeof response !== 'object') {
      return [];
    }

    const data = (response as Record<string, unknown>).data;
    if (!data || typeof data !== 'object') {
      return [];
    }

    const createGiftStagings = (data as Record<string, unknown>)
      .createGiftStagings;
    if (!Array.isArray(createGiftStagings)) {
      return [];
    }

    const ids: string[] = [];
    for (const record of createGiftStagings) {
      if (!record || typeof record !== 'object') {
        continue;
      }
      const id = (record as Record<string, unknown>).id;
      if (typeof id === 'string' && id.trim().length > 0) {
        ids.push(id.trim());
      }
    }

    return ids;
  }

  private ensureBatchUpsertResponseMatches(
    requestedIds: string[],
    responseIds: string[],
  ): void {
    if (responseIds.length !== requestedIds.length) {
      throw new BadRequestException(
        `batch upsert response length mismatch: expected ${requestedIds.length}, got ${responseIds.length}`,
      );
    }

    const requestedSet = new Set(requestedIds);
    const responseSet = new Set(responseIds);
    if (requestedSet.size !== responseSet.size) {
      throw new BadRequestException(
        'batch upsert response ids contain duplicates',
      );
    }
    for (const id of requestedSet) {
      if (!responseSet.has(id)) {
        throw new BadRequestException(
          `batch upsert response missing requested id "${id}"`,
        );
      }
    }
  }

  private toListItem(entity: GiftStagingRecordModel): GiftStagingListItem {
    const receiptMeta = extractReceiptMeta(entity);
    return {
      id: entity.id,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
      processingStatus: entity.processingStatus,
      validationStatus: entity.validationStatus,
      dedupeStatus: entity.dedupeStatus,
      errorDetail: entity.errorDetail,
      intakeSource: entity.intakeSource,
      sourceFingerprint: entity.sourceFingerprint,
      externalId: entity.externalId,
      giftBatchId: entity.giftBatchId,
      autoProcess: entity.autoProcess ?? false,
      amountMicros: entity.amountMicros,
      currencyCode: entity.currencyCode,
      feeAmountMicros: entity.feeAmountMicros,
      feeCurrencyCode: entity.feeCurrencyCode,
      giftDate: entity.giftDate,
      expectedAt: entity.expectedAt,
      paymentMethod: entity.paymentMethod,
      giftAidRequested: entity.giftAidRequested ?? false,
      giftAidDeclarationCaptured: entity.giftAidDeclarationCaptured,
      giftAidDeclarationDate: entity.giftAidDeclarationDate,
      giftAidCoverageScope: entity.giftAidCoverageScope,
      giftAidDeclarationSource: entity.giftAidDeclarationSource,
      giftAidTextVersion: entity.giftAidTextVersion,
      giftAidDeclarationId: entity.giftAidDeclarationId,
      donorId: entity.donorId,
      donorFirstName: entity.donorFirstName,
      donorLastName: entity.donorLastName,
      donorEmail: entity.donorEmail,
      donorAddress: entity.donorAddress,
      organizationName: entity.organizationName,
      fundId: entity.fundId,
      appealId: entity.appealId,
      appealSegmentId: entity.appealSegmentId,
      trackingCodeId: entity.trackingCodeId,
      opportunityId: entity.opportunityId,
      giftIntent: entity.giftIntent,
      isInKind: entity.isInKind ?? false,
      inKindDescription: entity.inKindDescription,
      estimatedValue: entity.estimatedValue,
      provider: entity.provider,
      providerPaymentId: entity.providerPaymentId,
      providerContext: entity.providerContext,
      recurringAgreementId: entity.recurringAgreementId,
      giftPayoutId: entity.giftPayoutId,
      rawPayloadAvailable: Boolean(
        entity.rawPayload && entity.rawPayload.length > 0,
      ),
      notes: entity.notes,
      receiptStatus: receiptMeta?.receiptStatus,
      receiptPolicyApplied: receiptMeta?.receiptPolicyApplied,
      receiptChannel: receiptMeta?.receiptChannel,
      receiptTemplateVersion: receiptMeta?.receiptTemplateVersion,
      receiptError: receiptMeta?.receiptError,
      receiptDedupeKey: receiptMeta?.receiptDedupeKey,
      receiptSentAt: receiptMeta?.receiptSentAt,
      receiptWarnings: receiptMeta?.receiptWarnings,
      processingDiagnostics: entity.processingDiagnostics,
    };
  }

  private normalizeLimit(limit?: number): number {
    if (!limit || !Number.isFinite(limit)) {
      return 25;
    }
    return Math.max(1, Math.min(100, Math.floor(limit)));
  }

  private buildPath(basePath: string, params: Record<string, string>): string {
    if (!params || Object.keys(params).length === 0) {
      return basePath;
    }

    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, value);
      }
    });

    const queryString = searchParams.toString();
    return queryString ? `${basePath}?${queryString}` : basePath;
  }
}
