import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import {
  GiftStagingListItem,
  GiftStagingRecordModel,
  GiftStagingService,
  GiftStagingUpdateInput,
} from '../gift-staging/gift-staging.service';
import {
  DuplicateLookupResult,
  PersonIdentityService,
  PersonIdentityInput,
} from '../identity-resolution/person-identity.service';
import { StructuredLoggerService } from '../logging/structured-logger.service';
import {
  CorrelationContractFailure,
  isCorrelationContractFailure,
} from '../twenty/correlation-contract.failure';
import {
  buildDiagnosticsPayloadForDonorMatch as buildDiagnosticsPayloadForDonorMatchFn,
  buildIdentityKeyForDonorMatch as buildIdentityKeyForDonorMatchFn,
  extractContactForDonorMatch as extractContactForDonorMatchFn,
  extractExistingIdentityResolutionFromDiagnostics as extractExistingIdentityResolutionFromDiagnosticsFn,
  hasNonEmptyStringForDonorMatch as hasNonEmptyStringForDonorMatchFn,
  isPlainObjectForDonorMatch as isPlainObjectForDonorMatchFn,
  isRowInBatchForDonorMatch as isRowInBatchForDonorMatchFn,
  isSameIdentityResolutionOutcome as isSameIdentityResolutionOutcomeFn,
  normalizeCandidateIdsForDonorMatch as normalizeCandidateIdsForDonorMatchFn,
  normalizeOptionalStringForDonorMatch as normalizeOptionalStringForDonorMatchFn,
  resolveDedupeStatusForDonorMatch as resolveDedupeStatusForDonorMatchFn,
  resolveOutcomeFromCandidates as resolveOutcomeFromCandidatesFn,
  serializeComparableValueForDonorMatch as serializeComparableValueForDonorMatchFn,
  serializeUpdatesForGrouping as serializeUpdatesForGroupingFn,
} from './gift-batch-donor-match.logic';
import { GiftBatchService } from './gift-batch.service';

type DonorMatchRunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'completed_with_errors'
  | 'failed';

type DonorMatchOutcomeStatus =
  | 'already_resolved'
  | 'auto_linked'
  | 'partial_match_review'
  | 'no_match'
  | 'insufficient_identity'
  | 'error'
  | 'created_donor';

interface DonorMatchOutcome {
  stagingId: string;
  status: DonorMatchOutcomeStatus;
  reason?: string;
  matchedDonorId?: string;
  candidateDonorIds?: string[];
}

interface DonorMatchOutcomeTemplate {
  status: DonorMatchOutcomeStatus;
  reason?: string;
  matchedDonorId?: string;
  candidateDonorIds?: string[];
}

export interface StartDonorMatchRunInput {
  maxRows?: number;
}

export interface DonorMatchRunSnapshot {
  runId: string;
  batchId: string;
  status: DonorMatchRunStatus;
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
  outcomes: DonorMatchOutcome[];
}

interface DonorMatchRunState {
  runId: string;
  batchId: string;
  status: DonorMatchRunStatus;
  maxRows?: number;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  totalCandidates: number;
  attempted: number;
  resolved: number;
  reviewRequired: number;
  noMatch: number;
  insufficientIdentity: number;
  errors: number;
  outcomes: DonorMatchOutcome[];
}

type CreateDonorsRunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'completed_with_errors'
  | 'failed';

export interface StartCreateDonorsRunInput {
  stagingIds?: string[];
}

export interface CreateDonorsRunSnapshot {
  runId: string;
  batchId: string;
  status: CreateDonorsRunStatus;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  progress: {
    submitted: number;
    attempted: number;
    created: number;
    skipped: number;
    errors: number;
    remaining: number;
  };
  outcomes: DonorMatchOutcome[];
}

interface CreateDonorsRunState {
  runId: string;
  batchId: string;
  status: CreateDonorsRunStatus;
  stagingIds: string[];
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  attempted: number;
  created: number;
  skipped: number;
  errors: number;
  outcomes: DonorMatchOutcome[];
}

interface ProcessSelectedRowsResult {
  attempted: number;
  created: number;
  skipped: number;
  errors: number;
  outcomes: DonorMatchOutcome[];
}

interface CreateDonorEntry {
  row: CreateDonorRow;
  contact: PersonIdentityInput;
}

interface CreateDonorRow {
  id: string;
  giftBatchId?: string;
  donorId?: string;
  companyId?: string;
  donorFirstName?: string;
  donorLastName?: string;
  donorEmail?: string;
  dedupeStatus?: string;
  errorDetail?: string;
  processingDiagnostics?: Record<string, unknown>;
}

interface IdentityResolutionDiagnostics {
  runId: string;
  status: DonorMatchOutcomeStatus;
  reason?: string;
  matchedDonorId?: string;
  candidateDonorIds?: string[];
  processedAt: string;
}

interface RowPersistenceIntent {
  stagingId: string;
  updates: GiftStagingUpdateInput;
}

interface OutcomePersistence {
  outcome: DonorMatchOutcome;
  intent?: RowPersistenceIntent;
}

const MAX_OUTCOMES_RETAINED = 200;

@Injectable()
export class GiftBatchDonorMatchService {
  private readonly logContext = GiftBatchDonorMatchService.name;
  private readonly runsById = new Map<string, DonorMatchRunState>();
  private readonly activeRunIdByBatch = new Map<string, string>();
  private readonly createDonorsRunsById = new Map<
    string,
    CreateDonorsRunState
  >();
  private readonly activeCreateDonorsRunIdByBatch = new Map<string, string>();
  private readonly lookupDelayMs: number;
  private readonly createChunkSize: number;
  private readonly createDelayMs: number;
  private readonly lookupBatchSize: number;

  constructor(
    private readonly giftBatchService: GiftBatchService,
    private readonly giftStagingService: GiftStagingService,
    private readonly personIdentityService: PersonIdentityService,
    private readonly structuredLogger: StructuredLoggerService,
    private readonly configService: ConfigService,
  ) {
    this.lookupDelayMs = this.resolveDelayMs(
      this.configService.get<string>('FUNDRAISING_DONOR_MATCH_LOOKUP_DELAY_MS'),
      250,
    );
    this.lookupBatchSize = this.resolveChunkSize(
      this.configService.get<string>(
        'FUNDRAISING_DONOR_MATCH_LOOKUP_BATCH_SIZE',
      ),
      20,
    );
    this.createChunkSize = this.resolveChunkSize(
      this.configService.get<string>(
        'FUNDRAISING_DONOR_MATCH_CREATE_CHUNK_SIZE',
      ),
      25,
    );
    this.createDelayMs = this.resolveDelayMs(
      this.configService.get<string>('FUNDRAISING_DONOR_MATCH_CREATE_DELAY_MS'),
      800,
    );
  }

  async startRun(
    batchIdRaw: string,
    payload: StartDonorMatchRunInput = {},
  ): Promise<DonorMatchRunSnapshot> {
    const batchId = this.ensureBatchId(batchIdRaw);
    await this.ensureBatchExists(batchId);

    const existingRunId = this.activeRunIdByBatch.get(batchId);
    if (existingRunId) {
      const existing = this.runsById.get(existingRunId);
      if (
        existing &&
        (existing.status === 'queued' || existing.status === 'running')
      ) {
        throw new ConflictException(
          `A donor-match run is already active for batch ${batchId}`,
        );
      }
    }

    const runId = this.createRunId();
    const state: DonorMatchRunState = {
      runId,
      batchId,
      status: 'queued',
      maxRows: this.normalizeMaxRows(payload.maxRows),
      createdAt: new Date().toISOString(),
      totalCandidates: 0,
      attempted: 0,
      resolved: 0,
      reviewRequired: 0,
      noMatch: 0,
      insufficientIdentity: 0,
      errors: 0,
      outcomes: [],
    };

    this.runsById.set(runId, state);
    this.activeRunIdByBatch.set(batchId, runId);

    setTimeout(() => {
      void this.executeRun(runId);
    }, 0);

    return this.toSnapshot(state);
  }

  getRun(batchIdRaw: string, runIdRaw: string): DonorMatchRunSnapshot {
    const batchId = this.ensureBatchId(batchIdRaw);
    const runId = runIdRaw.trim();
    const state = this.runsById.get(runId);
    if (!state || state.batchId !== batchId) {
      throw new NotFoundException('Donor-match run not found');
    }
    return this.toSnapshot(state);
  }

  async startCreateDonorsRun(
    batchIdRaw: string,
    payload: StartCreateDonorsRunInput = {},
  ): Promise<CreateDonorsRunSnapshot> {
    const batchId = this.ensureBatchId(batchIdRaw);
    await this.ensureBatchExists(batchId);

    const stagingIds = this.normalizeSelectedIds(payload.stagingIds);
    if (stagingIds.length === 0) {
      throw new BadRequestException('stagingIds must include at least one id');
    }

    const existingRunId = this.activeCreateDonorsRunIdByBatch.get(batchId);
    if (existingRunId) {
      const existing = this.createDonorsRunsById.get(existingRunId);
      if (
        existing &&
        (existing.status === 'queued' || existing.status === 'running')
      ) {
        throw new ConflictException(
          `A create-donors run is already active for batch ${batchId}`,
        );
      }
    }

    const runId = this.createRunId();
    const state: CreateDonorsRunState = {
      runId,
      batchId,
      status: 'queued',
      stagingIds,
      createdAt: new Date().toISOString(),
      attempted: 0,
      created: 0,
      skipped: 0,
      errors: 0,
      outcomes: [],
    };

    this.createDonorsRunsById.set(runId, state);
    this.activeCreateDonorsRunIdByBatch.set(batchId, runId);

    setTimeout(() => {
      void this.executeCreateDonorsRun(runId);
    }, 0);

    return this.toCreateDonorsRunSnapshot(state);
  }

  getCreateDonorsRun(
    batchIdRaw: string,
    runIdRaw: string,
  ): CreateDonorsRunSnapshot {
    const batchId = this.ensureBatchId(batchIdRaw);
    const runId = runIdRaw.trim();
    const state = this.createDonorsRunsById.get(runId);
    if (!state || state.batchId !== batchId) {
      throw new NotFoundException('Create-donors run not found');
    }
    return this.toCreateDonorsRunSnapshot(state);
  }

  private async executeRun(runId: string): Promise<void> {
    const state = this.runsById.get(runId);
    if (!state) {
      return;
    }

    state.status = 'running';
    state.startedAt = new Date().toISOString();

    this.structuredLogger.info(
      'Started donor-match run',
      {
        event: 'gift_batch_donor_match_run_started',
        batchId: state.batchId,
        runId: state.runId,
        maxRows: state.maxRows,
      },
      this.logContext,
    );

    try {
      const candidates = await this.loadCandidateRows(
        state.batchId,
        state.maxRows,
      );
      state.totalCandidates = candidates.length;

      const lookupCache = new Map<string, DonorMatchOutcomeTemplate>();
      await this.processRowsWithConcurrency(state, candidates, lookupCache);

      state.finishedAt = new Date().toISOString();
      state.status = state.errors > 0 ? 'completed_with_errors' : 'completed';

      this.structuredLogger.info(
        'Finished donor-match run',
        {
          event: 'gift_batch_donor_match_run_finished',
          batchId: state.batchId,
          runId: state.runId,
          status: state.status,
          totalCandidates: state.totalCandidates,
          attempted: state.attempted,
          resolved: state.resolved,
          reviewRequired: state.reviewRequired,
          noMatch: state.noMatch,
          insufficientIdentity: state.insufficientIdentity,
          errors: state.errors,
        },
        this.logContext,
      );
    } catch (error) {
      state.status = 'failed';
      state.finishedAt = new Date().toISOString();
      this.structuredLogger.error(
        'Donor-match run failed',
        {
          event: 'gift_batch_donor_match_run_failed',
          batchId: state.batchId,
          runId: state.runId,
          message: error instanceof Error ? error.message : String(error),
        },
        this.logContext,
        error instanceof Error ? error : undefined,
      );
    } finally {
      this.activeRunIdByBatch.delete(state.batchId);
    }
  }

  private async executeCreateDonorsRun(runId: string): Promise<void> {
    const state = this.createDonorsRunsById.get(runId);
    if (!state) {
      return;
    }

    state.status = 'running';
    state.startedAt = new Date().toISOString();

    this.structuredLogger.info(
      'Started create-donors run',
      {
        event: 'gift_batch_create_donors_run_started',
        batchId: state.batchId,
        runId: state.runId,
        submitted: state.stagingIds.length,
      },
      this.logContext,
    );

    try {
      const result = await this.processSelectedRows(
        state.batchId,
        state.stagingIds,
        state.runId,
        (outcome) => {
          this.recordCreateDonorsRunOutcome(state, outcome);
        },
      );

      state.attempted = result.attempted;
      state.created = result.created;
      state.skipped = result.skipped;
      state.errors = result.errors;
      state.status = result.errors > 0 ? 'completed_with_errors' : 'completed';
      state.finishedAt = new Date().toISOString();

      this.structuredLogger.info(
        'Finished create-donors run',
        {
          event: 'gift_batch_create_donors_run_finished',
          batchId: state.batchId,
          runId: state.runId,
          status: state.status,
          submitted: state.stagingIds.length,
          attempted: state.attempted,
          created: state.created,
          skipped: state.skipped,
          errors: state.errors,
        },
        this.logContext,
      );
    } catch (error) {
      state.status = 'failed';
      state.finishedAt = new Date().toISOString();

      this.structuredLogger.error(
        'Create-donors run failed',
        {
          event: 'gift_batch_create_donors_run_failed',
          batchId: state.batchId,
          runId: state.runId,
          submitted: state.stagingIds.length,
          attempted: state.attempted,
          created: state.created,
          skipped: state.skipped,
          errors: state.errors,
          message: error instanceof Error ? error.message : String(error),
        },
        this.logContext,
        error instanceof Error ? error : undefined,
      );
    } finally {
      this.activeCreateDonorsRunIdByBatch.delete(state.batchId);
    }
  }

  private async processSelectedRows(
    batchId: string,
    stagingIds: string[],
    runId: string,
    onOutcome?: (outcome: DonorMatchOutcome) => void,
  ): Promise<ProcessSelectedRowsResult> {
    const outcomes: DonorMatchOutcome[] = [];
    let created = 0;
    let skipped = 0;
    let errors = 0;
    const creatableEntries: CreateDonorEntry[] = [];
    const intents: RowPersistenceIntent[] = [];
    const processedAt = new Date().toISOString();
    const selectedRows = await this.loadSelectedRowsForCreate(
      batchId,
      stagingIds,
    );

    const pushOutcome = (outcome: DonorMatchOutcome) => {
      outcomes.push(outcome);
      onOutcome?.(outcome);
      if (outcome.status === 'created_donor') {
        created += 1;
      } else if (outcome.status === 'error') {
        errors += 1;
      } else {
        skipped += 1;
      }
    };

    const pushPersistence = (persistence: OutcomePersistence) => {
      if (persistence.intent) {
        intents.push(persistence.intent);
      }
      pushOutcome(persistence.outcome);
    };

    for (const stagingId of stagingIds) {
      const row = selectedRows.get(stagingId);
      if (!row) {
        const directRow =
          await this.giftStagingService.getGiftStagingById(stagingId);
        if (
          directRow &&
          this.normalizeOptionalString(directRow.giftBatchId) &&
          this.normalizeOptionalString(directRow.giftBatchId) !== batchId
        ) {
          const persistence = this.buildOutcomePersistenceForCreateRow(
            this.mapRecordToCreateDonorRow(directRow),
            {
              status: 'error',
              reason: 'staging_row_not_in_batch',
            },
            {
              dedupeStatus: directRow.dedupeStatus,
            },
            runId,
            processedAt,
          );
          pushPersistence(persistence);
          continue;
        }

        pushOutcome({
          stagingId,
          status: 'error',
          reason: 'staging_row_not_found',
        });
        continue;
      }

      if (row.giftBatchId !== batchId) {
        const persistence = this.buildOutcomePersistenceForCreateRow(
          row,
          {
            status: 'error',
            reason: 'staging_row_not_in_batch',
          },
          {
            dedupeStatus: row.dedupeStatus,
          },
          runId,
          processedAt,
        );
        pushPersistence(persistence);
        continue;
      }

      if (
        this.hasNonEmptyString(row.donorId) ||
        this.hasNonEmptyString(row.companyId)
      ) {
        const persistence = this.buildOutcomePersistenceForCreateRow(
          row,
          {
            status: 'already_resolved',
            matchedDonorId: this.normalizeOptionalString(row.donorId),
            reason: 'row_already_has_identity',
          },
          {
            dedupeStatus: this.resolveDedupeStatus(
              'already_resolved',
              row.dedupeStatus,
            ),
          },
          runId,
          processedAt,
        );
        pushPersistence(persistence);
        continue;
      }

      const contact = this.extractContact(row);
      if (!contact.firstName || !contact.lastName) {
        const persistence = this.buildOutcomePersistenceForCreateRow(
          row,
          {
            status: 'insufficient_identity',
            reason: 'missing_donor_name',
          },
          {
            dedupeStatus: this.resolveDedupeStatus(
              'insufficient_identity',
              row.dedupeStatus,
            ),
          },
          runId,
          processedAt,
        );
        pushPersistence(persistence);
        continue;
      }

      creatableEntries.push({ row, contact });
    }

    for (
      let index = 0;
      index < creatableEntries.length;
      index += this.createChunkSize
    ) {
      const chunk = creatableEntries.slice(index, index + this.createChunkSize);
      const chunkPersistences = await this.createDonorsForChunk(
        batchId,
        chunk,
        runId,
        processedAt,
      );
      for (const persistence of chunkPersistences) {
        pushPersistence(persistence);
      }

      if (
        this.createDelayMs > 0 &&
        index + this.createChunkSize < creatableEntries.length
      ) {
        await this.sleep(this.createDelayMs);
      }
    }

    await this.persistRowIntents(intents);

    return {
      attempted: stagingIds.length,
      created,
      skipped,
      errors,
      outcomes,
    };
  }

  private async createDonorsForChunk(
    batchId: string,
    entries: CreateDonorEntry[],
    runId: string,
    processedAt: string,
  ): Promise<OutcomePersistence[]> {
    if (entries.length === 0) {
      return [];
    }

    if (entries.length === 1) {
      const single = entries[0];
      return [await this.createDonorForEntry(single, runId, processedAt)];
    }

    try {
      const donorIds = await this.personIdentityService.createPeopleBatch(
        entries.map((entry) => entry.contact),
      );
      if (donorIds.length !== entries.length) {
        throw new CorrelationContractFailure(
          '/batch/people',
          'response_length_mismatch',
          `Unexpected createPeople response length: expected ${entries.length}, got ${donorIds.length}`,
        );
      }

      const persistences: OutcomePersistence[] = [];
      for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        const donorIdRaw = donorIds[index];
        if (typeof donorIdRaw !== 'string' || donorIdRaw.trim().length === 0) {
          throw new CorrelationContractFailure(
            '/batch/people',
            'missing_record_id',
            'Batch create response missing person id',
          );
        }
        const donorId = donorIdRaw.trim();
        const persistence = this.buildOutcomePersistenceForCreateRow(
          entry.row,
          {
            status: 'created_donor',
            matchedDonorId: donorId,
            reason: 'created_from_batch_people',
          },
          {
            donorId,
            dedupeStatus: this.resolveDedupeStatus(
              'created_donor',
              entry.row.dedupeStatus,
            ),
            errorDetail: null,
          },
          runId,
          processedAt,
        );
        persistences.push(persistence);
      }

      return persistences;
    } catch (error) {
      if (isCorrelationContractFailure(error)) {
        this.structuredLogger.error(
          'Correlation contract failure while creating donors in batch',
          {
            event: 'gift_batch_create_donors_correlation_contract_failure',
            metricName: 'gift_batch_correlation_contract_failure_total',
            metricIncrement: 1,
            batchId,
            runId,
            endpoint: error.endpoint,
            chunkSize: entries.length,
            reason: error.reason,
            message: error.message,
          },
          this.logContext,
          error,
        );
        throw error;
      }

      const midpoint = Math.ceil(entries.length / 2);
      const left = await this.createDonorsForChunk(
        batchId,
        entries.slice(0, midpoint),
        runId,
        processedAt,
      );
      const right = await this.createDonorsForChunk(
        batchId,
        entries.slice(midpoint),
        runId,
        processedAt,
      );
      return [...left, ...right];
    }
  }

  private async createDonorForEntry(
    entry: CreateDonorEntry,
    runId: string,
    processedAt: string,
  ): Promise<OutcomePersistence> {
    try {
      const donorId = await this.personIdentityService.createPerson(
        entry.contact,
      );
      return this.buildOutcomePersistenceForCreateRow(
        entry.row,
        {
          status: 'created_donor',
          matchedDonorId: donorId,
          reason: 'created_from_selected_rows',
        },
        {
          donorId,
          dedupeStatus: this.resolveDedupeStatus(
            'created_donor',
            entry.row.dedupeStatus,
          ),
          errorDetail: null,
        },
        runId,
        processedAt,
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return this.buildOutcomePersistenceForCreateRow(
        entry.row,
        {
          status: 'error',
          reason,
        },
        {
          dedupeStatus: this.resolveDedupeStatus(
            'error',
            entry.row.dedupeStatus,
          ),
          errorDetail: reason,
        },
        runId,
        processedAt,
      );
    }
  }

  private async processRowsWithConcurrency(
    state: DonorMatchRunState,
    rows: GiftStagingListItem[],
    lookupCache: Map<string, DonorMatchOutcomeTemplate>,
  ): Promise<void> {
    const rowMap = new Map(rows.map((row) => [row.id, row]));
    const unresolvedRows: GiftStagingListItem[] = [];
    const intents: RowPersistenceIntent[] = [];
    const processedAt = new Date().toISOString();

    for (const row of rows) {
      if (
        this.hasNonEmptyString(row.donorId) ||
        this.hasNonEmptyString(row.companyId)
      ) {
        const persistence = this.buildOutcomePersistenceForRow(
          row,
          state.runId,
          {
            status: 'already_resolved',
            matchedDonorId: this.normalizeOptionalString(row.donorId),
            reason: 'row_already_has_identity',
          },
          processedAt,
        );
        if (persistence.intent) {
          intents.push(persistence.intent);
        }
        this.recordOutcome(state, persistence.outcome);
        continue;
      }

      const contact = this.extractContact(row);
      if (!contact.firstName || !contact.lastName) {
        const persistence = this.buildOutcomePersistenceForRow(
          row,
          state.runId,
          {
            status: contact.email
              ? 'partial_match_review'
              : 'insufficient_identity',
            reason: contact.email
              ? 'email_only_requires_manual_review'
              : 'missing_donor_name',
          },
          processedAt,
        );
        if (persistence.intent) {
          intents.push(persistence.intent);
        }
        this.recordOutcome(state, persistence.outcome);
        continue;
      }

      const identityKey = this.buildIdentityKey(contact);
      const cached = lookupCache.get(identityKey);
      if (cached) {
        const persistence = this.buildOutcomePersistenceForRow(
          row,
          state.runId,
          {
            ...cached,
            candidateDonorIds: cached.candidateDonorIds
              ? [...cached.candidateDonorIds]
              : undefined,
          },
          processedAt,
        );
        if (persistence.intent) {
          intents.push(persistence.intent);
        }
        this.recordOutcome(state, persistence.outcome);
        continue;
      }

      unresolvedRows.push(row);
    }

    for (
      let index = 0;
      index < unresolvedRows.length;
      index += this.lookupBatchSize
    ) {
      const chunk = unresolvedRows.slice(index, index + this.lookupBatchSize);
      const chunkOutcomes = await this.evaluateRowsByBatchLookup(
        chunk,
        lookupCache,
      );

      for (const resolved of chunkOutcomes) {
        const row = rowMap.get(resolved.rowId);
        if (!row) {
          continue;
        }
        const persistence = this.buildOutcomePersistenceForRow(
          row,
          state.runId,
          resolved.outcome,
          processedAt,
        );
        if (persistence.intent) {
          intents.push(persistence.intent);
        }
        this.recordOutcome(state, persistence.outcome);
      }

      if (
        this.lookupDelayMs > 0 &&
        index + this.lookupBatchSize < unresolvedRows.length
      ) {
        await this.sleep(this.lookupDelayMs);
      }
    }

    await this.persistRowIntents(intents);
  }

  private async evaluateRowsByBatchLookup(
    rows: GiftStagingListItem[],
    lookupCache: Map<string, DonorMatchOutcomeTemplate>,
  ): Promise<Array<{ rowId: string; outcome: DonorMatchOutcomeTemplate }>> {
    if (rows.length === 0) {
      return [];
    }

    const contacts = rows.map((row) => this.extractContact(row));
    const lookupResults =
      await this.personIdentityService.lookupDuplicateCandidatesBatch(contacts);

    const outcomes: Array<{
      rowId: string;
      outcome: DonorMatchOutcomeTemplate;
    }> = [];

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const contact = contacts[index];
      const identityKey = this.buildIdentityKey(contact);
      const lookupResult =
        index < lookupResults.length
          ? lookupResults[index]
          : ({ error: 'missing_lookup_result' } as DuplicateLookupResult);

      if (lookupResult.error) {
        outcomes.push({
          rowId: row.id,
          outcome: {
            status: 'error',
            reason: lookupResult.error,
          },
        });
        continue;
      }

      const outcome = this.resolveOutcomeFromCandidates(
        contact,
        lookupResult.candidates,
      );
      lookupCache.set(identityKey, outcome);
      outcomes.push({
        rowId: row.id,
        outcome: {
          ...outcome,
          candidateDonorIds: outcome.candidateDonorIds
            ? [...outcome.candidateDonorIds]
            : undefined,
        },
      });
    }

    return outcomes;
  }

  private resolveOutcomeFromCandidates(
    contact: PersonIdentityInput,
    candidates: DuplicateLookupResult['candidates'],
  ): DonorMatchOutcomeTemplate {
    return resolveOutcomeFromCandidatesFn(
      contact,
      candidates,
    ) as DonorMatchOutcomeTemplate;
  }

  private async persistRowIntents(
    intents: RowPersistenceIntent[],
  ): Promise<void> {
    if (intents.length === 0) {
      return;
    }

    const groups = new Map<
      string,
      { updates: GiftStagingUpdateInput; stagingIds: string[] }
    >();

    for (const intent of intents) {
      const key = this.serializeUpdates(intent.updates);
      const existing = groups.get(key);
      if (existing) {
        existing.stagingIds.push(intent.stagingId);
        continue;
      }
      groups.set(key, {
        updates: intent.updates,
        stagingIds: [intent.stagingId],
      });
    }

    const uniqueIntents: RowPersistenceIntent[] = [];
    for (const group of groups.values()) {
      if (group.stagingIds.length === 1) {
        uniqueIntents.push({
          stagingId: group.stagingIds[0],
          updates: group.updates,
        });
        continue;
      }
      await this.persistIntentGroupWithFallback(
        group.stagingIds,
        group.updates,
      );
    }

    await this.persistUniqueIntentsWithUpsert(uniqueIntents);
  }

  private async persistIntentGroupWithFallback(
    stagingIds: string[],
    updates: GiftStagingUpdateInput,
  ): Promise<void> {
    if (stagingIds.length === 0) {
      return;
    }

    if (stagingIds.length === 1) {
      await this.giftStagingService.patchGiftStagingById(
        stagingIds[0],
        updates,
      );
      return;
    }

    if (stagingIds.length <= 60) {
      try {
        await this.giftStagingService.patchGiftStagingBatchByIds(
          stagingIds,
          updates,
        );
        return;
      } catch {
        const midpoint = Math.ceil(stagingIds.length / 2);
        await this.persistIntentGroupWithFallback(
          stagingIds.slice(0, midpoint),
          updates,
        );
        await this.persistIntentGroupWithFallback(
          stagingIds.slice(midpoint),
          updates,
        );
        return;
      }
    }

    for (let index = 0; index < stagingIds.length; index += 60) {
      const chunk = stagingIds.slice(index, index + 60);
      await this.persistIntentGroupWithFallback(chunk, updates);
    }
  }

  private async persistUniqueIntentsWithUpsert(
    intents: RowPersistenceIntent[],
  ): Promise<void> {
    if (intents.length === 0) {
      return;
    }

    const allowedIds = new Set(intents.map((intent) => intent.stagingId));
    for (let index = 0; index < intents.length; index += 60) {
      const chunk = intents.slice(index, index + 60);
      await this.persistUniqueIntentChunkWithFallback(chunk, allowedIds);
    }
  }

  private async persistUniqueIntentChunkWithFallback(
    intents: RowPersistenceIntent[],
    allowedIds: ReadonlySet<string>,
  ): Promise<void> {
    if (intents.length === 0) {
      return;
    }

    if (intents.length === 1) {
      const single = intents[0];
      await this.giftStagingService.patchGiftStagingById(
        single.stagingId,
        single.updates,
      );
      return;
    }

    try {
      await this.giftStagingService.upsertGiftStagingBatch(
        intents.map((intent) => ({
          id: intent.stagingId,
          updates: intent.updates,
        })),
        allowedIds,
        { trustIds: true },
      );
      return;
    } catch {
      const midpoint = Math.ceil(intents.length / 2);
      await this.persistUniqueIntentChunkWithFallback(
        intents.slice(0, midpoint),
        allowedIds,
      );
      await this.persistUniqueIntentChunkWithFallback(
        intents.slice(midpoint),
        allowedIds,
      );
    }
  }

  private buildOutcomePersistenceForRow(
    row: GiftStagingListItem,
    runId: string,
    outcome: DonorMatchOutcomeTemplate,
    processedAt: string,
  ): OutcomePersistence {
    const diagnostics = this.buildDiagnosticsPayload(
      row.processingDiagnostics,
      runId,
      outcome,
      processedAt,
    );

    const updates: GiftStagingUpdateInput = {
      dedupeStatus: this.resolveDedupeStatus(outcome.status, row.dedupeStatus),
      processingDiagnostics: diagnostics,
      errorDetail:
        outcome.status === 'error'
          ? (outcome.reason ?? 'Donor match failed')
          : null,
    };

    if (outcome.status === 'auto_linked' && outcome.matchedDonorId) {
      updates.donorId = outcome.matchedDonorId;
    }

    const intent = this.buildRowPersistenceIntentIfChanged(row.id, updates, {
      donorId: row.donorId,
      dedupeStatus: row.dedupeStatus,
      errorDetail: row.errorDetail,
      processingDiagnostics: row.processingDiagnostics,
    });

    return {
      outcome: {
        stagingId: row.id,
        status: outcome.status,
        reason: outcome.reason,
        matchedDonorId: outcome.matchedDonorId,
        candidateDonorIds: outcome.candidateDonorIds
          ? [...outcome.candidateDonorIds]
          : undefined,
      },
      intent,
    };
  }

  private serializeUpdates(updates: GiftStagingUpdateInput): string {
    return serializeUpdatesForGroupingFn(updates);
  }

  private buildRowPersistenceIntentIfChanged(
    stagingId: string,
    updates: GiftStagingUpdateInput,
    current: {
      donorId?: string;
      dedupeStatus?: string;
      errorDetail?: string;
      processingDiagnostics?: Record<string, unknown>;
    },
  ): RowPersistenceIntent | undefined {
    const hasChanges =
      (updates.donorId !== undefined &&
        this.normalizeOptionalString(updates.donorId) !==
          this.normalizeOptionalString(current.donorId)) ||
      (updates.dedupeStatus !== undefined &&
        this.normalizeOptionalString(updates.dedupeStatus) !==
          this.normalizeOptionalString(current.dedupeStatus)) ||
      (updates.errorDetail !== undefined &&
        this.normalizeOptionalString(updates.errorDetail) !==
          this.normalizeOptionalString(current.errorDetail)) ||
      (updates.processingDiagnostics !== undefined &&
        this.serializeComparableValue(updates.processingDiagnostics) !==
          this.serializeComparableValue(current.processingDiagnostics));

    if (!hasChanges) {
      return undefined;
    }

    return {
      stagingId,
      updates,
    };
  }

  private buildOutcomePersistenceForCreateRow(
    row: CreateDonorRow,
    outcome: DonorMatchOutcomeTemplate,
    extraUpdates: GiftStagingUpdateInput,
    runId: string,
    processedAt: string,
  ): OutcomePersistence {
    const diagnostics = this.buildDiagnosticsPayload(
      row.processingDiagnostics,
      runId,
      outcome,
      processedAt,
    );

    const updates: GiftStagingUpdateInput = {
      ...extraUpdates,
      processingDiagnostics: diagnostics,
    };

    const intent = this.buildRowPersistenceIntentIfChanged(row.id, updates, {
      donorId: row.donorId,
      dedupeStatus: row.dedupeStatus,
      errorDetail: row.errorDetail,
      processingDiagnostics: row.processingDiagnostics,
    });

    return {
      outcome: {
        stagingId: row.id,
        status: outcome.status,
        reason: outcome.reason,
        matchedDonorId: outcome.matchedDonorId,
        candidateDonorIds: outcome.candidateDonorIds
          ? [...outcome.candidateDonorIds]
          : undefined,
      },
      intent,
    };
  }

  private buildDiagnosticsPayload(
    existing: Record<string, unknown> | undefined,
    runId: string,
    outcome: DonorMatchOutcomeTemplate,
    processedAt = new Date().toISOString(),
  ): Record<string, unknown> {
    return buildDiagnosticsPayloadForDonorMatchFn(
      existing,
      runId,
      outcome,
      processedAt,
    );
  }

  private extractExistingIdentityResolution(
    diagnostics: Record<string, unknown>,
  ): IdentityResolutionDiagnostics | undefined {
    return extractExistingIdentityResolutionFromDiagnosticsFn(diagnostics) as
      | IdentityResolutionDiagnostics
      | undefined;
  }

  private isSameIdentityResolutionOutcome(
    existing: IdentityResolutionDiagnostics,
    outcome: DonorMatchOutcomeTemplate,
  ): boolean {
    return isSameIdentityResolutionOutcomeFn(existing, outcome);
  }

  private normalizeCandidateIds(value: unknown): string[] | undefined {
    return normalizeCandidateIdsForDonorMatchFn(value);
  }

  private serializeComparableValue(value: unknown): string {
    return serializeComparableValueForDonorMatchFn(value);
  }

  private recordOutcome(
    state: DonorMatchRunState,
    outcome: DonorMatchOutcome,
  ): void {
    state.attempted += 1;
    switch (outcome.status) {
      case 'already_resolved':
      case 'auto_linked':
      case 'created_donor':
        state.resolved += 1;
        break;
      case 'partial_match_review':
        state.reviewRequired += 1;
        break;
      case 'no_match':
        state.noMatch += 1;
        break;
      case 'insufficient_identity':
        state.insufficientIdentity += 1;
        break;
      case 'error':
        state.errors += 1;
        break;
      default:
        state.errors += 1;
        break;
    }

    state.outcomes.push(outcome);
    if (state.outcomes.length > MAX_OUTCOMES_RETAINED) {
      state.outcomes = state.outcomes.slice(
        state.outcomes.length - MAX_OUTCOMES_RETAINED,
      );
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
        if (!this.isRowInBatch(row, batchId)) {
          continue;
        }
        if (row.processingStatus === 'processed') {
          continue;
        }
        if (
          this.hasNonEmptyString(row.donorId) ||
          this.hasNonEmptyString(row.companyId)
        ) {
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

  private isRowInBatch(row: GiftStagingListItem, batchId: string): boolean {
    return isRowInBatchForDonorMatchFn(row, batchId);
  }

  private toSnapshot(state: DonorMatchRunState): DonorMatchRunSnapshot {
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
        resolved: state.resolved,
        reviewRequired: state.reviewRequired,
        noMatch: state.noMatch,
        insufficientIdentity: state.insufficientIdentity,
        errors: state.errors,
        remaining: Math.max(0, state.totalCandidates - state.attempted),
      },
      outcomes: [...state.outcomes],
    };
  }

  private toCreateDonorsRunSnapshot(
    state: CreateDonorsRunState,
  ): CreateDonorsRunSnapshot {
    return {
      runId: state.runId,
      batchId: state.batchId,
      status: state.status,
      createdAt: state.createdAt,
      startedAt: state.startedAt,
      finishedAt: state.finishedAt,
      progress: {
        submitted: state.stagingIds.length,
        attempted: state.attempted,
        created: state.created,
        skipped: state.skipped,
        errors: state.errors,
        remaining: Math.max(0, state.stagingIds.length - state.attempted),
      },
      outcomes: [...state.outcomes],
    };
  }

  private recordCreateDonorsRunOutcome(
    state: CreateDonorsRunState,
    outcome: DonorMatchOutcome,
  ): void {
    state.attempted += 1;
    if (outcome.status === 'created_donor') {
      state.created += 1;
    } else if (outcome.status === 'error') {
      state.errors += 1;
    } else {
      state.skipped += 1;
    }
    state.outcomes.push(outcome);
    if (state.outcomes.length > MAX_OUTCOMES_RETAINED) {
      state.outcomes = state.outcomes.slice(
        state.outcomes.length - MAX_OUTCOMES_RETAINED,
      );
    }
  }

  private resolveDedupeStatus(
    outcomeStatus: DonorMatchOutcomeStatus,
    currentStatus?: string,
  ): string | undefined {
    return resolveDedupeStatusForDonorMatchFn(outcomeStatus, currentStatus);
  }

  private extractContact(
    row: Pick<
      CreateDonorRow,
      'donorFirstName' | 'donorLastName' | 'donorEmail'
    >,
  ): PersonIdentityInput {
    return extractContactForDonorMatchFn(row);
  }

  private buildIdentityKey(contact: PersonIdentityInput): string {
    return buildIdentityKeyForDonorMatchFn(contact);
  }

  private ensureBatchId(value: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException('giftBatchId is required');
    }
    return value.trim();
  }

  private async ensureBatchExists(batchId: string): Promise<void> {
    const response = (await this.giftBatchService.getGiftBatch(
      batchId,
      {},
    )) as {
      data?: { giftBatch?: { id?: string } };
    };
    const foundId = response?.data?.giftBatch?.id;
    if (!foundId) {
      throw new NotFoundException('Gift batch not found');
    }
  }

  private normalizeSelectedIds(rawIds: unknown): string[] {
    if (!Array.isArray(rawIds)) {
      return [];
    }

    const unique = new Set<string>();
    for (const value of rawIds) {
      if (typeof value !== 'string') {
        continue;
      }
      const trimmed = value.trim();
      if (trimmed.length > 0) {
        unique.add(trimmed);
      }
    }

    return Array.from(unique);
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

  private normalizeOptionalString(value: unknown): string | undefined {
    return normalizeOptionalStringForDonorMatchFn(value);
  }

  private hasNonEmptyString(value: unknown): boolean {
    return hasNonEmptyStringForDonorMatchFn(value);
  }

  private isPlainObject(value: unknown): value is Record<string, unknown> {
    return isPlainObjectForDonorMatchFn(value);
  }

  private resolveDelayMs(raw: string | undefined, fallback: number): number {
    if (!raw) {
      return fallback;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return fallback;
    }
    return Math.min(parsed, 10_000);
  }

  private resolveChunkSize(raw: string | undefined, fallback: number): number {
    if (!raw) {
      return fallback;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return fallback;
    }
    return Math.min(parsed, 60);
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async loadSelectedRowsForCreate(
    batchId: string,
    stagingIds: string[],
  ): Promise<Map<string, CreateDonorRow>> {
    const targetIds = new Set(stagingIds);
    const selected = new Map<string, CreateDonorRow>();
    let cursor: string | undefined;

    while (targetIds.size > 0) {
      const response = await this.giftStagingService.listGiftStaging({
        cursor,
        limit: 100,
        sort: 'updatedAt:asc',
        giftBatchId: batchId,
      });

      for (const row of response.data) {
        if (!this.isRowInBatch(row, batchId)) {
          continue;
        }
        if (!targetIds.has(row.id)) {
          continue;
        }

        selected.set(row.id, this.mapListItemToCreateDonorRow(row));
        targetIds.delete(row.id);
      }

      if (!response.meta.nextCursor) {
        break;
      }
      cursor = response.meta.nextCursor;
    }

    return selected;
  }

  private mapListItemToCreateDonorRow(
    row: GiftStagingListItem,
  ): CreateDonorRow {
    return {
      id: row.id,
      giftBatchId: row.giftBatchId,
      donorId: row.donorId,
      companyId: row.companyId,
      donorFirstName: row.donorFirstName,
      donorLastName: row.donorLastName,
      donorEmail: row.donorEmail,
      dedupeStatus: row.dedupeStatus,
      errorDetail: row.errorDetail,
      processingDiagnostics: row.processingDiagnostics,
    };
  }

  private mapRecordToCreateDonorRow(
    row: GiftStagingRecordModel,
  ): CreateDonorRow {
    return {
      id: row.id,
      giftBatchId: row.giftBatchId,
      donorId: row.donorId,
      companyId: row.companyId,
      donorFirstName: row.donorFirstName,
      donorLastName: row.donorLastName,
      donorEmail: row.donorEmail,
      dedupeStatus: row.dedupeStatus,
      errorDetail: row.errorDetail,
      processingDiagnostics: row.processingDiagnostics,
    };
  }
}
