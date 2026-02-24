import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { buildTwentyGiftPayload } from '../gift/gift-payload.util';
import { NormalizedGiftCreatePayload } from '../gift/gift.types';
import {
  GiftStagingListItem,
  GiftStagingService,
} from '../gift-staging/gift-staging.service';
import {
  GiftStagingProcessingService,
  ProcessGiftResult,
} from '../gift-staging/gift-staging-processing.service';
import { StructuredLoggerService } from '../logging/structured-logger.service';
import {
  CorrelationContractFailure,
  isCorrelationContractFailure,
} from '../twenty/correlation-contract.failure';
import { TwentyApiService } from '../twenty/twenty-api.service';
import {
  BatchIdentityReadinessSummary,
  computeIdentityReadiness,
  isRowBatchProcessable,
  isRowInBatch,
  normalizeOptionalString,
  requiresRowFallbackForParity,
} from './gift-batch-processing.logic';
import { GiftBatchService } from './gift-batch.service';

type BatchRunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'completed_with_errors'
  | 'failed';

type BatchRunOutcomeKind = 'processed' | 'deferred' | 'error';

interface BatchRunOutcome {
  stagingId: string;
  kind: BatchRunOutcomeKind;
  reason?: string;
}

interface BatchExecutionMetrics {
  batchPathProcessed: number;
  rowFallbackProcessed: number;
  rowFallbackErrors: number;
  rowFallbackDeferred: number;
  splitOperations: number;
}

export interface StartGiftBatchRunInput {
  maxRows?: number;
}

export interface GiftBatchRunSnapshot {
  runId: string;
  batchId: string;
  status: BatchRunStatus;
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
  preflight: {
    identityReadiness: BatchIdentityReadinessSummary;
  };
  execution: BatchExecutionMetrics;
  outcomes: BatchRunOutcome[];
}

interface GiftBatchRunState {
  runId: string;
  batchId: string;
  status: BatchRunStatus;
  maxRows?: number;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  totalCandidates: number;
  attempted: number;
  processed: number;
  deferred: number;
  errors: number;
  identityReadiness: BatchIdentityReadinessSummary;
  batchPathProcessed: number;
  rowFallbackProcessed: number;
  rowFallbackErrors: number;
  rowFallbackDeferred: number;
  splitOperations: number;
  outcomes: BatchRunOutcome[];
}

type BatchExecutorMode = 'row' | 'hybrid';

interface BatchGiftEntry {
  row: GiftStagingListItem;
  payload: Record<string, unknown>;
}

interface BatchWritebackEntry {
  stagingId: string;
  giftId: string;
}

const MAX_OUTCOMES_RETAINED = 200;
const RESUMABLE_BATCH_STATUSES = new Set([
  'open',
  'processed_with_issues',
  'process_failed',
  '',
]);

@Injectable()
export class GiftBatchProcessingService {
  private readonly logContext = GiftBatchProcessingService.name;
  private readonly runsById = new Map<string, GiftBatchRunState>();
  private readonly activeRunIdByBatch = new Map<string, string>();
  private readonly executorMode: BatchExecutorMode;
  private readonly rowDelayMs: number;
  private readonly batchChunkSize: number;
  private readonly batchDelayMs: number;

  constructor(
    private readonly giftBatchService: GiftBatchService,
    private readonly giftStagingService: GiftStagingService,
    private readonly giftStagingProcessingService: GiftStagingProcessingService,
    private readonly twentyApiService: TwentyApiService,
    private readonly structuredLogger: StructuredLoggerService,
    private readonly configService: ConfigService,
  ) {
    this.executorMode = this.resolveExecutorMode(
      this.configService.get<string>('FUNDRAISING_BATCH_PROCESS_EXECUTOR_MODE'),
    );
    this.rowDelayMs = this.resolveRowDelayMs(
      this.configService.get<string>('FUNDRAISING_BATCH_PROCESS_ROW_DELAY_MS'),
    );
    this.batchChunkSize = this.resolveBatchChunkSize(
      this.configService.get<string>('FUNDRAISING_BATCH_PROCESS_CHUNK_SIZE'),
    );
    this.batchDelayMs = this.resolveBatchDelayMs(
      this.configService.get<string>(
        'FUNDRAISING_BATCH_PROCESS_BATCH_DELAY_MS',
      ),
    );
  }

  async startRun(
    batchIdRaw: string,
    payload: StartGiftBatchRunInput = {},
  ): Promise<GiftBatchRunSnapshot> {
    const batchId = this.ensureBatchId(batchIdRaw);

    const initialBatchRecord = await this.getBatchRecord(batchId);
    await this.recoverMissingActiveRun(initialBatchRecord);
    const batchRecord = await this.getBatchRecord(batchId);
    this.ensureBatchStatusAllowsRun(batchRecord.status);

    const existingRunId = this.activeRunIdByBatch.get(batchId);
    if (existingRunId) {
      const existing = this.runsById.get(existingRunId);
      if (
        existing &&
        (existing.status === 'queued' || existing.status === 'running')
      ) {
        throw new ConflictException(
          `A processing run is already active for batch ${batchId}`,
        );
      }
    }

    const runId = this.createRunId();
    const state: GiftBatchRunState = {
      runId,
      batchId,
      status: 'queued',
      maxRows: this.normalizeMaxRows(payload.maxRows),
      createdAt: new Date().toISOString(),
      totalCandidates: 0,
      attempted: 0,
      processed: 0,
      deferred: 0,
      errors: 0,
      identityReadiness: {
        resolved: 0,
        unresolved: 0,
        insufficientIdentity: 0,
        partialReviewPending: 0,
      },
      batchPathProcessed: 0,
      rowFallbackProcessed: 0,
      rowFallbackErrors: 0,
      rowFallbackDeferred: 0,
      splitOperations: 0,
      outcomes: [],
    };

    this.runsById.set(runId, state);
    this.activeRunIdByBatch.set(batchId, runId);

    await this.safeUpdateBatchStatus(batchId, 'processing');

    setTimeout(() => {
      void this.executeRun(runId);
    }, 0);

    return this.toSnapshot(state);
  }

  getRun(batchIdRaw: string, runIdRaw: string): GiftBatchRunSnapshot {
    const batchId = this.ensureBatchId(batchIdRaw);
    const runId = runIdRaw.trim();
    const state = this.runsById.get(runId);
    if (!state || state.batchId !== batchId) {
      void this.recoverMissingActiveRunByBatchId(batchId);
      throw new NotFoundException('Batch processing run not found');
    }
    return this.toSnapshot(state);
  }

  private async executeRun(runId: string): Promise<void> {
    const state = this.runsById.get(runId);
    if (!state) {
      return;
    }

    state.status = 'running';
    state.startedAt = new Date().toISOString();

    this.structuredLogger.info(
      'Started batch processing run',
      {
        event: 'gift_batch_process_run_started',
        batchId: state.batchId,
        runId: state.runId,
        maxRows: state.maxRows,
        executorMode: this.executorMode,
        batchChunkSize: this.batchChunkSize,
      },
      this.logContext,
    );

    try {
      const candidates = await this.loadCandidateRows(
        state.batchId,
        state.maxRows,
      );
      state.totalCandidates = candidates.length;
      state.identityReadiness = computeIdentityReadiness(candidates);

      if (this.executorMode === 'row') {
        await this.processRowsViaRowExecutor(state, candidates);
      } else {
        await this.processRowsViaHybridExecutor(state, candidates);
      }

      state.finishedAt = new Date().toISOString();
      if (state.errors > 0 || state.deferred > 0) {
        state.status = 'completed_with_errors';
      } else {
        state.status = 'completed';
      }

      const batchStatus =
        state.status === 'completed' ? 'processed' : 'processed_with_issues';
      await this.safeUpdateBatchCompletion(state, batchStatus);

      this.structuredLogger.info(
        'Finished batch processing run',
        {
          event: 'gift_batch_process_run_finished',
          batchId: state.batchId,
          runId: state.runId,
          status: state.status,
          totalCandidates: state.totalCandidates,
          attempted: state.attempted,
          processed: state.processed,
          deferred: state.deferred,
          errors: state.errors,
          identityReadiness: state.identityReadiness,
          batchPathProcessed: state.batchPathProcessed,
          rowFallbackProcessed: state.rowFallbackProcessed,
          rowFallbackErrors: state.rowFallbackErrors,
          rowFallbackDeferred: state.rowFallbackDeferred,
          splitOperations: state.splitOperations,
        },
        this.logContext,
      );
    } catch (error) {
      state.status = 'failed';
      state.finishedAt = new Date().toISOString();
      await this.safeUpdateBatchStatus(state.batchId, 'process_failed');

      this.structuredLogger.error(
        'Batch processing run failed',
        {
          event: 'gift_batch_process_run_failed',
          batchId: state.batchId,
          runId: state.runId,
          attempted: state.attempted,
          processed: state.processed,
          deferred: state.deferred,
          errors: state.errors,
          message: error instanceof Error ? error.message : String(error),
        },
        this.logContext,
        error instanceof Error ? error : undefined,
      );
    } finally {
      this.activeRunIdByBatch.delete(state.batchId);
    }
  }

  private async loadCandidateRows(
    batchId: string,
    maxRows?: number,
  ): Promise<GiftStagingListItem[]> {
    const candidates: GiftStagingListItem[] = [];
    let cursor: string | undefined;

    do {
      const response = await this.giftStagingService.listGiftStaging({
        cursor,
        limit: 100,
        sort: 'updatedAt:asc',
        giftBatchId: batchId,
      });

      for (const row of response.data) {
        if (!isRowInBatch(row, batchId)) {
          continue;
        }
        if (row.processingStatus === 'processed') {
          continue;
        }
        candidates.push(row);
        if (maxRows !== undefined && candidates.length >= maxRows) {
          return candidates;
        }
      }

      cursor = response.meta.nextCursor;
    } while (cursor);

    return candidates;
  }

  private async processRowsViaRowExecutor(
    state: GiftBatchRunState,
    candidates: GiftStagingListItem[],
  ): Promise<void> {
    for (const row of candidates) {
      const result = await this.giftStagingProcessingService.processGift({
        stagingId: row.id,
      });
      this.recordResult(state, result);

      if (this.rowDelayMs > 0) {
        await this.sleep(this.rowDelayMs);
      }
    }
  }

  private async processRowsViaHybridExecutor(
    state: GiftBatchRunState,
    candidates: GiftStagingListItem[],
  ): Promise<void> {
    for (
      let index = 0;
      index < candidates.length;
      index += this.batchChunkSize
    ) {
      const chunk = candidates.slice(index, index + this.batchChunkSize);
      await this.processHybridChunk(state, chunk);
      if (
        this.batchDelayMs > 0 &&
        index + this.batchChunkSize < candidates.length
      ) {
        await this.sleep(this.batchDelayMs);
      }
    }
  }

  private async processHybridChunk(
    state: GiftBatchRunState,
    rows: GiftStagingListItem[],
  ): Promise<void> {
    const batchEntries: BatchGiftEntry[] = [];

    for (const row of rows) {
      if (!isRowBatchProcessable(row) || requiresRowFallbackForParity(row)) {
        await this.processSingleRowFallback(state, row);
        continue;
      }

      const entry = this.buildBatchGiftEntry(row);
      if (!entry) {
        await this.processSingleRowFallback(state, row);
        continue;
      }

      batchEntries.push(entry);
    }

    if (batchEntries.length === 0) {
      return;
    }

    await this.processHybridEntries(state, batchEntries);
  }

  private async processHybridEntries(
    state: GiftBatchRunState,
    entries: BatchGiftEntry[],
  ): Promise<void> {
    try {
      const writebacks = await this.createBatchGifts(entries);
      await this.persistBatchWritebacks(state, writebacks);
    } catch (error) {
      if (isCorrelationContractFailure(error)) {
        const reason = `correlation_contract_failure:${error.reason}`;
        this.structuredLogger.error(
          'Correlation contract failure while processing batch gifts',
          {
            event: 'gift_batch_process_correlation_contract_failure',
            metricName: 'gift_batch_correlation_contract_failure_total',
            metricIncrement: 1,
            batchId: state.batchId,
            runId: state.runId,
            endpoint: error.endpoint,
            chunkSize: entries.length,
            reason: error.reason,
            message: error.message,
          },
          this.logContext,
          error,
        );

        for (const entry of entries) {
          this.recordError(state, entry.row.id, reason);
          await this.safeSetRowProcessFailed(entry.row.id, reason);
        }

        throw error;
      }

      const batchErrorReason = this.resolveBatchErrorMessage(error);
      if (entries.length <= 1) {
        const [single] = entries;
        if (single) {
          await this.processSingleRowFallback(
            state,
            single.row,
            batchErrorReason,
          );
        }
        return;
      }

      state.splitOperations += 1;
      const midpoint = Math.ceil(entries.length / 2);
      await this.processHybridEntries(state, entries.slice(0, midpoint));
      await this.processHybridEntries(state, entries.slice(midpoint));
    }
  }

  private async persistBatchWritebacks(
    state: GiftBatchRunState,
    writebacks: BatchWritebackEntry[],
  ): Promise<void> {
    if (writebacks.length === 0) {
      return;
    }

    if (writebacks.length === 1) {
      await this.persistSingleBatchWriteback(state, writebacks[0]);
      return;
    }

    if (writebacks.length <= 60) {
      const allowedIds = new Set(
        writebacks.map((writeback) => writeback.stagingId),
      );
      try {
        await this.giftStagingService.upsertGiftStagingBatch(
          writebacks.map((writeback) => ({
            id: writeback.stagingId,
            updates: {
              processingStatus: 'processed',
              validationStatus: 'passed',
              dedupeStatus: 'passed',
              giftId: writeback.giftId,
            },
          })),
          allowedIds,
          { trustIds: true },
        );

        for (const writeback of writebacks) {
          this.recordProcessed(state, writeback.stagingId);
          state.batchPathProcessed += 1;
        }
        return;
      } catch {
        const midpoint = Math.ceil(writebacks.length / 2);
        await this.persistBatchWritebacks(state, writebacks.slice(0, midpoint));
        await this.persistBatchWritebacks(state, writebacks.slice(midpoint));
        return;
      }
    }

    for (let index = 0; index < writebacks.length; index += 60) {
      const chunk = writebacks.slice(index, index + 60);
      await this.persistBatchWritebacks(state, chunk);
    }
  }

  private async persistSingleBatchWriteback(
    state: GiftBatchRunState,
    writeback: BatchWritebackEntry,
  ): Promise<void> {
    const writebackSucceeded = await this.giftStagingService.markProcessedById(
      writeback.stagingId,
      writeback.giftId,
    );
    if (!writebackSucceeded) {
      await this.handleStagingWritebackFailure(
        state,
        writeback.stagingId,
        writeback.giftId,
      );
      return;
    }
    this.recordProcessed(state, writeback.stagingId);
    state.batchPathProcessed += 1;
  }

  private async processSingleRowFallback(
    state: GiftBatchRunState,
    row: GiftStagingListItem,
    batchErrorReason?: string,
  ): Promise<void> {
    const result = await this.giftStagingProcessingService.processGift({
      stagingId: row.id,
    });
    this.recordResult(state, result);
    this.recordRowFallbackResult(state, result);

    if (result.status === 'error' && batchErrorReason) {
      await this.safeSetRowProcessFailed(row.id, batchErrorReason);
    }

    if (this.rowDelayMs > 0) {
      await this.sleep(this.rowDelayMs);
    }
  }

  private async createBatchGifts(
    entries: BatchGiftEntry[],
  ): Promise<BatchWritebackEntry[]> {
    if (entries.length === 0) {
      return [];
    }

    const response = await this.twentyApiService.request(
      'POST',
      '/batch/gifts',
      entries.map((entry) => entry.payload),
      this.logContext,
    );

    const body =
      response && typeof response === 'object'
        ? (response as { data?: { createGifts?: unknown[] } })
        : undefined;
    const created = Array.isArray(body?.data?.createGifts)
      ? body.data?.createGifts
      : [];

    if (created.length !== entries.length) {
      throw new CorrelationContractFailure(
        '/batch/gifts',
        'response_length_mismatch',
        `Unexpected createGifts response length: expected ${entries.length}, got ${created.length}`,
      );
    }

    const mapped: Array<{ stagingId: string; giftId: string }> = [];
    for (let index = 0; index < created.length; index += 1) {
      const record = created[index];
      const giftId =
        record && typeof record === 'object'
          ? (record as { id?: unknown }).id
          : undefined;
      if (typeof giftId !== 'string' || giftId.trim().length === 0) {
        throw new CorrelationContractFailure(
          '/batch/gifts',
          'missing_record_id',
          'Batch create response missing gift id',
        );
      }
      mapped.push({
        stagingId: entries[index].row.id,
        giftId: giftId.trim(),
      });
    }

    return mapped;
  }

  private buildBatchGiftEntry(
    row: GiftStagingListItem,
  ): BatchGiftEntry | undefined {
    const amountMicros =
      typeof row.amountMicros === 'number' && Number.isFinite(row.amountMicros)
        ? Math.round(row.amountMicros)
        : undefined;
    const currencyCode = normalizeOptionalString(row.currencyCode);
    const donorId = normalizeOptionalString(row.donorId);
    const companyId = normalizeOptionalString(row.companyId);

    if (
      typeof amountMicros !== 'number' ||
      !currencyCode ||
      (!donorId && !companyId)
    ) {
      return undefined;
    }

    const payload: NormalizedGiftCreatePayload = {
      amount: {
        amountMicros,
        currencyCode,
      },
      donorId,
      companyId,
      externalId: normalizeOptionalString(row.externalId),
      paymentMethod: normalizeOptionalString(row.paymentMethod),
      intakeSource: normalizeOptionalString(row.intakeSource),
      sourceFingerprint: normalizeOptionalString(row.sourceFingerprint),
      appealId: normalizeOptionalString(row.appealId),
      appealSegmentId: normalizeOptionalString(row.appealSegmentId),
      trackingCodeId: normalizeOptionalString(row.trackingCodeId),
      fundId: normalizeOptionalString(row.fundId),
      opportunityId: normalizeOptionalString(row.opportunityId),
      giftDate: normalizeOptionalString(row.giftDate),
      giftBatchId: normalizeOptionalString(row.giftBatchId),
      notes: normalizeOptionalString(row.notes),
      recurringAgreementId: normalizeOptionalString(row.recurringAgreementId),
      expectedAt: normalizeOptionalString(row.expectedAt),
      provider: normalizeOptionalString(row.provider),
      providerPaymentId: normalizeOptionalString(row.providerPaymentId),
      providerContext: row.providerContext,
      giftIntent: normalizeOptionalString(row.giftIntent),
      isInKind: typeof row.isInKind === 'boolean' ? row.isInKind : undefined,
      inKindDescription: normalizeOptionalString(row.inKindDescription),
      estimatedValue:
        typeof row.estimatedValue === 'number' &&
        Number.isFinite(row.estimatedValue)
          ? row.estimatedValue
          : undefined,
      giftPayoutId: normalizeOptionalString(row.giftPayoutId),
      feeAmount:
        typeof row.feeAmountMicros === 'number' &&
        Number.isFinite(row.feeAmountMicros) &&
        normalizeOptionalString(row.feeCurrencyCode)
          ? {
              amountMicros: Math.round(row.feeAmountMicros),
              currencyCode:
                normalizeOptionalString(row.feeCurrencyCode) ?? currencyCode,
            }
          : undefined,
    };

    return {
      row,
      payload: buildTwentyGiftPayload(payload),
    };
  }

  private recordResult(
    state: GiftBatchRunState,
    result: ProcessGiftResult,
  ): void {
    if (result.status === 'processed') {
      this.recordProcessed(state, result.stagingId);
      return;
    }

    if (result.status === 'deferred') {
      this.recordDeferred(state, result.stagingId, result.reason);
      return;
    }

    this.recordError(state, result.stagingId, result.error);
  }

  private recordProcessed(state: GiftBatchRunState, stagingId: string): void {
    state.attempted += 1;
    state.processed += 1;
    this.pushOutcome(state, {
      stagingId,
      kind: 'processed',
    });
  }

  private recordDeferred(
    state: GiftBatchRunState,
    stagingId: string,
    reason?: string,
  ): void {
    state.attempted += 1;
    state.deferred += 1;
    this.pushOutcome(state, {
      stagingId,
      kind: 'deferred',
      reason,
    });
  }

  private recordError(
    state: GiftBatchRunState,
    stagingId: string,
    reason?: string,
  ): void {
    state.attempted += 1;
    state.errors += 1;
    this.pushOutcome(state, {
      stagingId,
      kind: 'error',
      reason,
    });
  }

  private recordRowFallbackResult(
    state: GiftBatchRunState,
    result: ProcessGiftResult,
  ): void {
    if (result.status === 'processed') {
      state.rowFallbackProcessed += 1;
      return;
    }
    if (result.status === 'deferred') {
      state.rowFallbackDeferred += 1;
      return;
    }
    state.rowFallbackErrors += 1;
  }

  private async safeSetRowProcessFailed(
    stagingId: string,
    batchErrorReason: string,
  ): Promise<void> {
    const detail = this.formatBatchErrorDetail(batchErrorReason);
    try {
      await this.giftStagingService.updateStatusById(stagingId, {
        processingStatus: 'process_failed',
        errorDetail: detail,
      });
    } catch (error) {
      this.structuredLogger.warn(
        'Failed to persist batch fallback error detail on staging row',
        {
          event: 'gift_batch_process_row_error_persist_failed',
          stagingId,
          message: error instanceof Error ? error.message : String(error),
        },
        this.logContext,
      );
    }
  }

  private async handleStagingWritebackFailure(
    state: GiftBatchRunState,
    stagingId: string,
    giftId: string,
  ): Promise<void> {
    const reason = `Gift created (${giftId}) but staging writeback failed`;
    this.recordError(state, stagingId, reason);

    try {
      await this.giftStagingService.updateStatusById(stagingId, {
        processingStatus: 'process_failed',
        errorDetail: reason,
      });
    } catch (error) {
      this.structuredLogger.warn(
        'Failed to persist staging writeback failure status',
        {
          event: 'gift_batch_process_writeback_failure_persist_failed',
          stagingId,
          giftId,
          message: error instanceof Error ? error.message : String(error),
        },
        this.logContext,
      );
    }
  }

  private formatBatchErrorDetail(reason: string): string {
    const normalized = reason.trim();
    if (normalized.length === 0) {
      return 'Batch process failed for this row during fallback isolation.';
    }
    return `Batch process failed: ${normalized}`;
  }

  private resolveBatchErrorMessage(error: unknown): string {
    if (error instanceof HttpException) {
      const response = error.getResponse();
      const messages = this.extractMessagesFromHttpExceptionResponse(response);
      if (messages.length > 0) {
        return messages.join('; ');
      }
    }

    if (error instanceof Error && error.message.trim().length > 0) {
      return error.message.trim();
    }
    return 'Batch create request failed';
  }

  private extractMessagesFromHttpExceptionResponse(
    response: unknown,
  ): string[] {
    if (Array.isArray(response)) {
      return response.filter(
        (entry): entry is string =>
          typeof entry === 'string' && entry.trim().length > 0,
      );
    }

    if (response && typeof response === 'object') {
      const messageField = (
        response as { messages?: unknown; message?: unknown }
      ).messages;
      if (Array.isArray(messageField)) {
        return messageField.filter(
          (entry): entry is string =>
            typeof entry === 'string' && entry.trim().length > 0,
        );
      }
      const fallbackMessage = (response as { message?: unknown }).message;
      if (
        typeof fallbackMessage === 'string' &&
        fallbackMessage.trim().length > 0
      ) {
        return [fallbackMessage.trim()];
      }
    }

    if (typeof response === 'string' && response.trim().length > 0) {
      try {
        const parsed: unknown = JSON.parse(response);
        return this.extractMessagesFromHttpExceptionResponse(parsed);
      } catch {
        return [response.trim()];
      }
    }

    return [];
  }

  private pushOutcome(
    state: GiftBatchRunState,
    outcome: BatchRunOutcome,
  ): void {
    state.outcomes.push(outcome);
    if (state.outcomes.length > MAX_OUTCOMES_RETAINED) {
      state.outcomes = state.outcomes.slice(
        state.outcomes.length - MAX_OUTCOMES_RETAINED,
      );
    }
  }

  private async getBatchRecord(batchId: string): Promise<{
    id: string;
    status: string;
  }> {
    const response = (await this.giftBatchService.getGiftBatch(
      batchId,
      {},
    )) as {
      data?: { giftBatch?: { id?: string; status?: string | null } };
    };
    const foundId = response?.data?.giftBatch?.id;
    if (!foundId) {
      throw new NotFoundException('Gift batch not found');
    }
    const rawStatus = response?.data?.giftBatch?.status;
    return {
      id: foundId,
      status: typeof rawStatus === 'string' ? rawStatus.trim() : '',
    };
  }

  private ensureBatchStatusAllowsRun(status: string): void {
    const normalized = status.trim();
    if (RESUMABLE_BATCH_STATUSES.has(normalized)) {
      return;
    }
    throw new ConflictException(
      `Batch status "${normalized}" does not allow processing.`,
    );
  }

  private async recoverMissingActiveRunByBatchId(
    batchId: string,
  ): Promise<void> {
    try {
      const batchRecord = await this.getBatchRecord(batchId);
      await this.recoverMissingActiveRun(batchRecord);
    } catch {
      // no-op; missing runs are surfaced as NotFound to caller
    }
  }

  private async recoverMissingActiveRun(batchRecord: {
    id: string;
    status: string;
  }): Promise<void> {
    if (batchRecord.status !== 'processing') {
      return;
    }
    const activeRunId = this.activeRunIdByBatch.get(batchRecord.id);
    if (!activeRunId) {
      await this.safeUpdateBatchStatus(batchRecord.id, 'process_failed');
      return;
    }
    const activeState = this.runsById.get(activeRunId);
    if (
      !activeState ||
      (activeState.status !== 'queued' && activeState.status !== 'running')
    ) {
      await this.safeUpdateBatchStatus(batchRecord.id, 'process_failed');
    }
  }

  private async safeUpdateBatchStatus(
    batchId: string,
    status: string,
  ): Promise<void> {
    try {
      await this.giftBatchService.updateGiftBatch(batchId, { status });
    } catch (error) {
      this.structuredLogger.warn(
        'Failed to update gift batch status',
        {
          event: 'gift_batch_process_update_status_failed',
          batchId,
          status,
          message: error instanceof Error ? error.message : String(error),
        },
        this.logContext,
      );
    }
  }

  private async safeUpdateBatchCompletion(
    state: GiftBatchRunState,
    status: string,
  ): Promise<void> {
    try {
      await this.giftBatchService.updateGiftBatch(state.batchId, {
        status,
        totalCount: state.totalCandidates,
        processedCount: state.processed,
      });
    } catch (error) {
      this.structuredLogger.warn(
        'Failed to update gift batch completion fields',
        {
          event: 'gift_batch_process_update_completion_failed',
          batchId: state.batchId,
          runId: state.runId,
          status,
          totalCount: state.totalCandidates,
          processedCount: state.processed,
          message: error instanceof Error ? error.message : String(error),
        },
        this.logContext,
      );
    }
  }

  private toSnapshot(state: GiftBatchRunState): GiftBatchRunSnapshot {
    return {
      runId: state.runId,
      batchId: state.batchId,
      status: state.status,
      createdAt: state.createdAt,
      startedAt: state.startedAt,
      finishedAt: state.finishedAt,
      progress: {
        totalCandidates: state.totalCandidates,
        attempted: state.attempted,
        processed: state.processed,
        deferred: state.deferred,
        errors: state.errors,
        remaining: Math.max(0, state.totalCandidates - state.attempted),
      },
      preflight: {
        identityReadiness: {
          ...state.identityReadiness,
        },
      },
      execution: {
        batchPathProcessed: state.batchPathProcessed,
        rowFallbackProcessed: state.rowFallbackProcessed,
        rowFallbackErrors: state.rowFallbackErrors,
        rowFallbackDeferred: state.rowFallbackDeferred,
        splitOperations: state.splitOperations,
      },
      outcomes: [...state.outcomes],
    };
  }

  private createRunId(): string {
    try {
      return randomUUID();
    } catch {
      return `run_${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
    }
  }

  private normalizeMaxRows(value: unknown): number | undefined {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return undefined;
    }
    const normalized = Math.floor(value);
    if (normalized <= 0) {
      return undefined;
    }
    return Math.min(normalized, 10_000);
  }

  private resolveExecutorMode(raw: string | undefined): BatchExecutorMode {
    if (typeof raw !== 'string') {
      return 'hybrid';
    }
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'row') {
      return 'row';
    }
    return 'hybrid';
  }

  private resolveBatchChunkSize(raw: string | undefined): number {
    if (!raw) {
      return 60;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return 60;
    }
    return Math.min(Math.max(parsed, 1), 60);
  }

  private resolveBatchDelayMs(raw: string | undefined): number {
    if (!raw) {
      return 800;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return 800;
    }
    return Math.min(parsed, 10_000);
  }

  private resolveRowDelayMs(raw: string | undefined): number {
    if (!raw) {
      return 600;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return 0;
    }
    return Math.min(parsed, 10_000);
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private ensureBatchId(value: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException('giftBatchId is required');
    }
    return value.trim();
  }
}
