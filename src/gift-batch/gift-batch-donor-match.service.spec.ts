import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GiftStagingService } from '../gift-staging/gift-staging.service';
import { PersonIdentityService } from '../identity-resolution/person-identity.service';
import { StructuredLoggerService } from '../logging/structured-logger.service';
import { CorrelationContractFailure } from '../twenty/correlation-contract.failure';
import { GiftBatchService } from './gift-batch.service';
import { GiftBatchDonorMatchService } from './gift-batch-donor-match.service';

describe('GiftBatchDonorMatchService', () => {
  let service: GiftBatchDonorMatchService;
  let giftBatchService: jest.Mocked<GiftBatchService>;
  let giftStagingService: jest.Mocked<GiftStagingService>;
  let personIdentityService: jest.Mocked<PersonIdentityService>;
  let logger: jest.Mocked<StructuredLoggerService>;
  let configService: jest.Mocked<ConfigService>;
  let patchGiftStagingByIdMock: jest.MockedFunction<
    GiftStagingService['patchGiftStagingById']
  >;
  let patchGiftStagingBatchByIdsMock: jest.MockedFunction<
    GiftStagingService['patchGiftStagingBatchByIds']
  >;
  let upsertGiftStagingBatchMock: jest.MockedFunction<
    GiftStagingService['upsertGiftStagingBatch']
  >;
  let createPersonMock: jest.MockedFunction<
    PersonIdentityService['createPerson']
  >;
  let createPeopleBatchMock: jest.MockedFunction<
    PersonIdentityService['createPeopleBatch']
  >;

  beforeEach(() => {
    patchGiftStagingByIdMock = jest.fn();
    patchGiftStagingBatchByIdsMock = jest.fn();
    upsertGiftStagingBatchMock = jest.fn();
    giftBatchService = {
      getGiftBatch: jest.fn(),
    } as unknown as jest.Mocked<GiftBatchService>;

    giftStagingService = {
      listGiftStaging: jest.fn(),
      patchGiftStagingById: patchGiftStagingByIdMock,
      patchGiftStagingBatchByIds: patchGiftStagingBatchByIdsMock,
      upsertGiftStagingBatch: upsertGiftStagingBatchMock,
      getGiftStagingById: jest.fn(),
    } as unknown as jest.Mocked<GiftStagingService>;

    createPersonMock = jest.fn();
    createPeopleBatchMock = jest.fn();
    personIdentityService = {
      lookupDuplicateCandidates: jest.fn(),
      lookupDuplicateCandidatesBatch: jest.fn(),
      createPerson: createPersonMock,
      createPeopleBatch: createPeopleBatchMock,
      findExistingPersonMatch: jest.fn(),
    } as unknown as jest.Mocked<PersonIdentityService>;

    logger = {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as jest.Mocked<StructuredLoggerService>;

    configService = {
      get: jest.fn().mockImplementation((key: string) => {
        if (key === 'FUNDRAISING_DONOR_MATCH_LOOKUP_DELAY_MS') {
          return '0';
        }
        if (key === 'FUNDRAISING_DONOR_MATCH_CREATE_CHUNK_SIZE') {
          return '25';
        }
        if (key === 'FUNDRAISING_DONOR_MATCH_CREATE_DELAY_MS') {
          return '0';
        }
        return undefined;
      }),
    } as unknown as jest.Mocked<ConfigService>;

    service = new GiftBatchDonorMatchService(
      giftBatchService,
      giftStagingService,
      personIdentityService,
      logger,
      configService,
    );

    patchGiftStagingBatchByIdsMock.mockResolvedValue({
      requestedCount: 0,
      updatedCount: 0,
    });
    upsertGiftStagingBatchMock.mockResolvedValue({
      requestedCount: 0,
      upsertedCount: 0,
      upsertedIds: [],
    });
  });

  const waitForCompletion = async (
    batchId: string,
    runId: string,
    timeoutMs = 2_000,
  ) => {
    const startedAt = Date.now();
    for (;;) {
      const snapshot = service.getRun(batchId, runId);
      if (snapshot.status !== 'queued' && snapshot.status !== 'running') {
        return snapshot;
      }
      if (Date.now() - startedAt > timeoutMs) {
        throw new Error(`run ${runId} did not complete in ${timeoutMs}ms`);
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };

  const waitForCreateDonorsCompletion = async (
    batchId: string,
    runId: string,
    timeoutMs = 2_000,
  ) => {
    const startedAt = Date.now();
    for (;;) {
      const snapshot = service.getCreateDonorsRun(batchId, runId);
      if (snapshot.status !== 'queued' && snapshot.status !== 'running') {
        return snapshot;
      }
      if (Date.now() - startedAt > timeoutMs) {
        throw new Error(
          `create-donors run ${runId} did not complete in ${timeoutMs}ms`,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };

  const expectUpsertRowsToIncludeUpdate = (
    rows: Parameters<GiftStagingService['upsertGiftStagingBatch']>[0],
    rowId: string,
    expectedUpdates: Record<string, unknown>,
  ) => {
    const matchingRow = rows.find((row) => row.id === rowId);
    expect(matchingRow).toBeDefined();
    expect(matchingRow?.updates).toMatchObject(expectedUpdates);
  };

  const getLatestUpsertCall = () => {
    const latestCall =
      upsertGiftStagingBatchMock.mock.calls[
        upsertGiftStagingBatchMock.mock.calls.length - 1
      ];
    expect(latestCall).toBeDefined();
    if (!latestCall) {
      throw new Error('expected upsertGiftStagingBatch to be called');
    }
    return latestCall;
  };

  it('runs donor-match and records explicit row outcomes', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-1',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorId: 'person-1',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-2',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorFirstName: 'Beth',
          donorLastName: 'Jones',
          donorEmail: 'beth@example.com',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-3',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorEmail: 'email-only@example.com',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-4',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorFirstName: 'Nina',
          donorLastName: 'Stone',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-5',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-out-of-batch',
          giftBatchId: 'batch-2',
          processingStatus: 'ready_for_process',
          donorFirstName: 'Ignore',
          donorLastName: 'Me',
          donorEmail: 'ignore@example.com',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    personIdentityService.lookupDuplicateCandidatesBatch.mockResolvedValue([
      {
        candidates: {
          candidateIds: ['person-20'],
          emailMatchedId: 'person-20',
          fallbackId: 'person-20',
        },
      },
      {
        candidates: {
          candidateIds: [],
        },
      },
    ]);

    giftStagingService.patchGiftStagingById.mockResolvedValue(undefined);

    const initial = await service.startRun('batch-1', {});
    const completed = await waitForCompletion('batch-1', initial.runId);

    expect(completed.status).toBe('completed');
    expect(completed.progress.totalCandidates).toBe(4);
    expect(completed.progress.attempted).toBe(4);
    expect(completed.progress.resolved).toBe(1);
    expect(completed.progress.reviewRequired).toBe(1);
    expect(completed.progress.noMatch).toBe(1);
    expect(completed.progress.insufficientIdentity).toBe(1);
    expect(completed.progress.errors).toBe(0);

    expect(upsertGiftStagingBatchMock).toHaveBeenCalled();
    const [upsertRows, allowedIds, upsertOptions] = getLatestUpsertCall();
    expect(allowedIds).toBeInstanceOf(Set);
    expect(upsertOptions).toEqual({ trustIds: true });
    expectUpsertRowsToIncludeUpdate(upsertRows, 'stg-2', {
      donorId: 'person-20',
      dedupeStatus: 'matched_existing',
    });
  });

  it('records explicit error outcomes when duplicate lookup fails', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-1',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorFirstName: 'Beth',
          donorLastName: 'Jones',
          donorEmail: 'beth@example.com',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    personIdentityService.lookupDuplicateCandidatesBatch.mockResolvedValue([
      {
        error: 'lookup failed',
      },
    ]);
    giftStagingService.patchGiftStagingById.mockResolvedValue(undefined);

    const initial = await service.startRun('batch-1', {});
    const completed = await waitForCompletion('batch-1', initial.runId);

    expect(completed.status).toBe('completed_with_errors');
    expect(completed.progress.errors).toBe(1);
    expect(completed.progress.noMatch).toBe(0);
    expect(completed.outcomes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          stagingId: 'stg-1',
          status: 'error',
          reason: 'lookup failed',
        }),
      ]),
    );
  });

  it('groups identical donor-match row updates into a batch patch call', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-a',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorFirstName: 'Ava',
          donorLastName: 'Stone',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-b',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorFirstName: 'Liam',
          donorLastName: 'Stone',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    personIdentityService.lookupDuplicateCandidatesBatch.mockResolvedValue([
      { candidates: { candidateIds: [] } },
      { candidates: { candidateIds: [] } },
    ]);

    const initial = await service.startRun('batch-1', {});
    const completed = await waitForCompletion('batch-1', initial.runId);

    expect(completed.status).toBe('completed');
    expect(completed.progress.noMatch).toBe(2);
    expect(patchGiftStagingBatchByIdsMock).toHaveBeenCalledWith(
      ['stg-a', 'stg-b'],
      expect.objectContaining({
        dedupeStatus: 'pending',
        errorDetail: null,
      }),
    );
    expect(patchGiftStagingByIdMock).not.toHaveBeenCalled();
  });

  it('skips staging writes when donor-match outcome does not change row state', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-a',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorFirstName: 'Ava',
          donorLastName: 'Stone',
          dedupeStatus: 'pending',
          processingDiagnostics: {
            identityResolution: {
              runId: 'previous-run',
              status: 'no_match',
              reason: 'no_duplicate_candidates',
              processedAt: '2026-01-01T00:00:00.000Z',
            },
          },
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    personIdentityService.lookupDuplicateCandidatesBatch.mockResolvedValue([
      { candidates: { candidateIds: [] } },
    ]);

    const initial = await service.startRun('batch-1', {});
    const completed = await waitForCompletion('batch-1', initial.runId);

    expect(completed.status).toBe('completed');
    expect(completed.progress.noMatch).toBe(1);
    expect(patchGiftStagingBatchByIdsMock).not.toHaveBeenCalled();
    expect(patchGiftStagingByIdMock).not.toHaveBeenCalled();
  });

  it('groups identical create-donors row updates into a batch patch call', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-x',
          giftBatchId: 'batch-1',
          donorFirstName: 'OnlyFirstA',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-y',
          giftBatchId: 'batch-1',
          donorFirstName: 'OnlyFirstB',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    const initial = await service.startCreateDonorsRun('batch-1', {
      stagingIds: ['stg-x', 'stg-y'],
    });
    const completed = await waitForCreateDonorsCompletion(
      'batch-1',
      initial.runId,
    );

    expect(completed.status).toBe('completed');
    expect(completed.progress.attempted).toBe(2);
    expect(completed.progress.created).toBe(0);
    expect(completed.progress.skipped).toBe(2);
    expect(completed.progress.errors).toBe(0);
    expect(patchGiftStagingBatchByIdsMock).toHaveBeenCalledWith(
      ['stg-x', 'stg-y'],
      expect.objectContaining({
        dedupeStatus: 'pending',
      }),
    );
    expect(createPeopleBatchMock).not.toHaveBeenCalled();
    expect(createPersonMock).not.toHaveBeenCalled();
  });

  it('rejects when a donor-match run is already active', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                data: [],
                meta: { hasMore: false },
              }),
            100,
          );
        }),
    );

    const run = await service.startRun('batch-1', {});
    await expect(service.startRun('batch-1', {})).rejects.toBeInstanceOf(
      ConflictException,
    );

    await waitForCompletion('batch-1', run.runId);
  });

  it('creates donors for selected unresolved rows via async run', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-create',
          giftBatchId: 'batch-1',
          donorFirstName: 'Ivy',
          donorLastName: 'Ray',
          donorEmail: 'ivy@example.com',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-missing-name',
          giftBatchId: 'batch-1',
          donorFirstName: 'OnlyFirst',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-existing',
          giftBatchId: 'batch-1',
          donorId: 'person-999',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });
    giftStagingService.getGiftStagingById.mockResolvedValue(undefined);

    personIdentityService.createPerson.mockResolvedValue('person-created-1');
    personIdentityService.createPeopleBatch.mockResolvedValue([
      'person-created-1',
    ]);
    giftStagingService.patchGiftStagingById.mockResolvedValue(undefined);

    const initial = await service.startCreateDonorsRun('batch-1', {
      stagingIds: ['stg-create', 'stg-missing-name', 'stg-existing', 'stg-404'],
    });
    const result = await waitForCreateDonorsCompletion(
      'batch-1',
      initial.runId,
    );

    expect(result.progress.attempted).toBe(4);
    expect(result.progress.created).toBe(1);
    expect(result.progress.skipped).toBe(2);
    expect(result.progress.errors).toBe(1);

    expect(upsertGiftStagingBatchMock).toHaveBeenCalled();
    {
      const [upsertRows, allowedIds, upsertOptions] = getLatestUpsertCall();
      expect(allowedIds).toBeInstanceOf(Set);
      expect(upsertOptions).toEqual({ trustIds: true });
      expectUpsertRowsToIncludeUpdate(upsertRows, 'stg-create', {
        donorId: 'person-created-1',
        dedupeStatus: 'matched_existing',
      });
    }
    expect(createPeopleBatchMock).not.toHaveBeenCalled();
  });

  it('creates donors via /batch/people when multiple rows are creatable', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-1',
          giftBatchId: 'batch-1',
          donorFirstName: 'Ava',
          donorLastName: 'Smith',
          donorEmail: 'ava@example.com',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-2',
          giftBatchId: 'batch-1',
          donorFirstName: 'Liam',
          donorLastName: 'Jones',
          donorEmail: 'liam@example.com',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    personIdentityService.createPeopleBatch.mockResolvedValue([
      'person-batch-1',
      'person-batch-2',
    ]);
    giftStagingService.patchGiftStagingById.mockResolvedValue(undefined);

    const initial = await service.startCreateDonorsRun('batch-1', {
      stagingIds: ['stg-1', 'stg-2'],
    });
    const result = await waitForCreateDonorsCompletion(
      'batch-1',
      initial.runId,
    );

    expect(result.progress.created).toBe(2);
    expect(result.progress.errors).toBe(0);
    expect(createPeopleBatchMock).toHaveBeenCalledTimes(1);
    expect(createPersonMock).not.toHaveBeenCalled();
    expect(upsertGiftStagingBatchMock).toHaveBeenCalled();
    {
      const [upsertRows, allowedIds, upsertOptions] = getLatestUpsertCall();
      expect(allowedIds).toBeInstanceOf(Set);
      expect(upsertOptions).toEqual({ trustIds: true });
      expectUpsertRowsToIncludeUpdate(upsertRows, 'stg-1', {
        donorId: 'person-batch-1',
        dedupeStatus: 'matched_existing',
      });
      expectUpsertRowsToIncludeUpdate(upsertRows, 'stg-2', {
        donorId: 'person-batch-2',
        dedupeStatus: 'matched_existing',
      });
    }
    expect(patchGiftStagingByIdMock).not.toHaveBeenCalled();
  });

  it('falls back to single-row creates when /batch/people fails', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-1',
          giftBatchId: 'batch-1',
          donorFirstName: 'Ava',
          donorLastName: 'Smith',
          donorEmail: 'ava@example.com',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-2',
          giftBatchId: 'batch-1',
          donorFirstName: 'Liam',
          donorLastName: 'Jones',
          donorEmail: 'liam@example.com',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    personIdentityService.createPeopleBatch.mockRejectedValue(
      new Error('batch create failed'),
    );
    personIdentityService.createPerson
      .mockResolvedValueOnce('person-single-1')
      .mockRejectedValueOnce(new Error('single create failed'));
    giftStagingService.patchGiftStagingById.mockResolvedValue(undefined);

    const initial = await service.startCreateDonorsRun('batch-1', {
      stagingIds: ['stg-1', 'stg-2'],
    });
    const result = await waitForCreateDonorsCompletion(
      'batch-1',
      initial.runId,
    );

    expect(result.progress.created).toBe(1);
    expect(result.progress.errors).toBe(1);
    expect(createPeopleBatchMock).toHaveBeenCalledTimes(1);
    expect(createPersonMock).toHaveBeenCalledTimes(2);
  });

  it('fails create-donors run without split/retry on correlation contract failure', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-1',
          giftBatchId: 'batch-1',
          donorFirstName: 'Ava',
          donorLastName: 'Smith',
          donorEmail: 'ava@example.com',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-2',
          giftBatchId: 'batch-1',
          donorFirstName: 'Liam',
          donorLastName: 'Jones',
          donorEmail: 'liam@example.com',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    personIdentityService.createPeopleBatch.mockRejectedValue(
      new CorrelationContractFailure(
        '/batch/people',
        'response_length_mismatch',
        'Unexpected createPeople response length',
      ),
    );

    const initial = await service.startCreateDonorsRun('batch-1', {
      stagingIds: ['stg-1', 'stg-2'],
    });
    const result = await waitForCreateDonorsCompletion(
      'batch-1',
      initial.runId,
    );

    expect(result.status).toBe('failed');
    expect(createPeopleBatchMock).toHaveBeenCalledTimes(1);
    expect(createPersonMock).not.toHaveBeenCalled();
  });

  it('starts and completes an async create-donors run', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1' } },
    });

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-create',
          giftBatchId: 'batch-1',
          donorFirstName: 'Ivy',
          donorLastName: 'Ray',
          donorEmail: 'ivy@example.com',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-existing',
          giftBatchId: 'batch-1',
          donorId: 'person-999',
          processingDiagnostics: {},
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });
    giftStagingService.getGiftStagingById.mockResolvedValue(undefined);

    personIdentityService.createPerson.mockResolvedValue('person-created-1');
    personIdentityService.createPeopleBatch.mockResolvedValue([
      'person-created-1',
      'person-created-2',
    ]);
    giftStagingService.patchGiftStagingById.mockResolvedValue(undefined);

    const initial = await service.startCreateDonorsRun('batch-1', {
      stagingIds: ['stg-create', 'stg-existing', 'stg-404'],
    });

    expect(initial.status).toBe('queued');
    expect(initial.progress.submitted).toBe(3);

    const completed = await waitForCreateDonorsCompletion(
      'batch-1',
      initial.runId,
    );
    expect(completed.status).toBe('completed_with_errors');
    expect(completed.progress.submitted).toBe(3);
    expect(completed.progress.attempted).toBe(3);
    expect(completed.progress.created).toBe(1);
    expect(completed.progress.skipped).toBe(1);
    expect(completed.progress.errors).toBe(1);
  });
});
