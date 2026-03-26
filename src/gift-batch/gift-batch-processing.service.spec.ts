import { ConflictException, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StructuredLoggerService } from '../logging/structured-logger.service';
import { GiftBatchService } from './gift-batch.service';
import { GiftBatchProcessingService } from './gift-batch-processing.service';
import { GiftStagingService } from '../gift-staging/gift-staging.service';
import { GiftStagingProcessingService } from '../gift-staging/gift-staging-processing.service';
import { TwentyApiService } from '../twenty/twenty-api.service';

describe('GiftBatchProcessingService', () => {
  let service: GiftBatchProcessingService;
  let giftBatchService: jest.Mocked<GiftBatchService>;
  let giftStagingService: jest.Mocked<GiftStagingService>;
  let giftStagingProcessingService: jest.Mocked<GiftStagingProcessingService>;
  let twentyApiService: jest.Mocked<TwentyApiService>;
  let logger: jest.Mocked<StructuredLoggerService>;
  let configService: jest.Mocked<ConfigService>;
  let updateGiftBatchMock: jest.MockedFunction<
    GiftBatchService['updateGiftBatch']
  >;
  let markProcessedByIdMock: jest.MockedFunction<
    GiftStagingService['markProcessedById']
  >;
  let upsertGiftStagingBatchMock: jest.MockedFunction<
    GiftStagingService['upsertGiftStagingBatch']
  >;
  let updateStatusByIdMock: jest.MockedFunction<
    GiftStagingService['updateStatusById']
  >;
  let processGiftMock: jest.MockedFunction<
    GiftStagingProcessingService['processGift']
  >;
  let twentyRequestMock: jest.MockedFunction<TwentyApiService['request']>;

  beforeEach(() => {
    updateGiftBatchMock = jest.fn();
    giftBatchService = {
      getGiftBatch: jest.fn(),
      updateGiftBatch: updateGiftBatchMock,
    } as unknown as jest.Mocked<GiftBatchService>;

    markProcessedByIdMock = jest.fn();
    upsertGiftStagingBatchMock = jest.fn();
    updateStatusByIdMock = jest.fn();
    giftStagingService = {
      listGiftStaging: jest.fn(),
      markProcessedById: markProcessedByIdMock,
      upsertGiftStagingBatch: upsertGiftStagingBatchMock,
      updateStatusById: updateStatusByIdMock,
    } as unknown as jest.Mocked<GiftStagingService>;

    processGiftMock = jest.fn();
    giftStagingProcessingService = {
      processGift: processGiftMock,
    } as unknown as jest.Mocked<GiftStagingProcessingService>;

    twentyRequestMock = jest.fn();
    twentyApiService = {
      request: twentyRequestMock,
    } as unknown as jest.Mocked<TwentyApiService>;

    logger = {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as jest.Mocked<StructuredLoggerService>;

    configService = {
      get: jest.fn().mockImplementation((key: string) => {
        if (key === 'FUNDRAISING_BATCH_PROCESS_EXECUTOR_MODE') {
          return 'row';
        }
        if (key === 'FUNDRAISING_BATCH_PROCESS_ROW_DELAY_MS') {
          return '0';
        }
        if (key === 'FUNDRAISING_BATCH_PROCESS_BATCH_DELAY_MS') {
          return '0';
        }
        if (key === 'FUNDRAISING_BATCH_PROCESS_CHUNK_SIZE') {
          return '60';
        }
        return undefined;
      }),
    } as unknown as jest.Mocked<ConfigService>;

    service = new GiftBatchProcessingService(
      giftBatchService,
      giftStagingService,
      giftStagingProcessingService,
      twentyApiService,
      logger,
      configService,
    );

    markProcessedByIdMock.mockResolvedValue(true);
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

  const expectUpsertRowsToIncludeUpdate = (
    rows: Parameters<GiftStagingService['upsertGiftStagingBatch']>[0],
    rowId: string,
    expectedUpdates: Record<string, unknown>,
  ) => {
    const matchingRow = rows.find((row) => row.id === rowId);
    expect(matchingRow).toBeDefined();
    expect(matchingRow?.updates).toMatchObject(expectedUpdates);
  };

  const findUpdateStatusCall = (stagingId: string) =>
    updateStatusByIdMock.mock.calls.find(([id]) => id === stagingId);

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

  it('processes a batch run and records mixed outcomes', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1', status: 'open' } },
    });
    giftBatchService.updateGiftBatch.mockResolvedValue({});

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-1',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-2',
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
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    giftStagingProcessingService.processGift
      .mockResolvedValueOnce({
        status: 'processed',
        giftId: 'gift-1',
        stagingId: 'stg-1',
      })
      .mockResolvedValueOnce({
        status: 'deferred',
        stagingId: 'stg-2',
        reason: 'not_ready',
      });

    const initial = await service.startRun('batch-1', {});
    expect(initial.status).toBe('queued');

    const completed = await waitForCompletion('batch-1', initial.runId);
    expect(completed.status).toBe('completed_with_errors');
    expect(completed.progress.totalCandidates).toBe(2);
    expect(completed.progress.attempted).toBe(2);
    expect(completed.progress.processed).toBe(1);
    expect(completed.progress.deferred).toBe(1);
    expect(completed.progress.errors).toBe(0);

    expect(updateGiftBatchMock).toHaveBeenCalledWith('batch-1', {
      status: 'processing',
    });
    expect(updateGiftBatchMock).toHaveBeenCalledWith('batch-1', {
      status: 'processed_with_issues',
      totalCount: 2,
      processedCount: 1,
    });
  });

  it('rejects when a run is already active for a batch', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1', status: 'open' } },
    });
    giftBatchService.updateGiftBatch.mockResolvedValue({});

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

  it('marks stale processing batch as failed before starting a new run', async () => {
    giftBatchService.getGiftBatch
      .mockResolvedValueOnce({
        data: { giftBatch: { id: 'batch-1', status: 'processing' } },
      })
      .mockResolvedValueOnce({
        data: { giftBatch: { id: 'batch-1', status: 'process_failed' } },
      });
    giftBatchService.updateGiftBatch.mockResolvedValue({});

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [],
      meta: { hasMore: false },
    });

    const run = await service.startRun('batch-1', {});
    await waitForCompletion('batch-1', run.runId);

    expect(updateGiftBatchMock).toHaveBeenCalledWith('batch-1', {
      status: 'process_failed',
    });
    expect(updateGiftBatchMock).toHaveBeenCalledWith('batch-1', {
      status: 'processing',
    });
  });

  it('rejects start when batch status is not resumable', async () => {
    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1', status: 'closed' } },
    });

    await expect(service.startRun('batch-1', {})).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('uses hybrid mode with split fallback and persists row-level batch failure detail', async () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'FUNDRAISING_BATCH_PROCESS_EXECUTOR_MODE') {
        return 'hybrid';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_ROW_DELAY_MS') {
        return '0';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_BATCH_DELAY_MS') {
        return '0';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_CHUNK_SIZE') {
        return '3';
      }
      return undefined;
    });

    service = new GiftBatchProcessingService(
      giftBatchService,
      giftStagingService,
      giftStagingProcessingService,
      twentyApiService,
      logger,
      configService,
    );

    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-1', status: 'open' } },
    });
    giftBatchService.updateGiftBatch.mockResolvedValue({});

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-1',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorId: 'person-1',
          amountMicros: 10_000_000,
          currencyCode: 'GBP',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-2',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorId: 'person-2',
          amountMicros: 11_000_000,
          currencyCode: 'GBP',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-3',
          giftBatchId: 'batch-1',
          processingStatus: 'ready_for_process',
          donorId: 'person-3',
          amountMicros: 12_000_000,
          currencyCode: 'GBP',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    const invalidRowMessage =
      'Invalid string value 123 for text field "amount.currencyCode"';

    twentyApiService.request.mockImplementation(
      (_method: string, path: string, body?: unknown) => {
        expect(path).toBe('/batch/gifts');
        const records = Array.isArray(body) ? body : [];
        if (records.length === 3) {
          return Promise.reject(
            new HttpException(
              JSON.stringify({ messages: [invalidRowMessage] }),
              400,
            ),
          );
        }
        if (records.length === 2) {
          return Promise.resolve({
            data: {
              createGifts: [{ id: 'gift-1' }, { id: 'gift-2' }],
            },
          });
        }
        if (records.length === 1) {
          return Promise.reject(
            new HttpException(
              JSON.stringify({ messages: [invalidRowMessage] }),
              400,
            ),
          );
        }
        return Promise.reject(new Error('unexpected batch size'));
      },
    );

    giftStagingProcessingService.processGift.mockResolvedValue({
      status: 'error',
      stagingId: 'stg-3',
      error: 'payload_invalid',
    });

    const run = await service.startRun('batch-1', {});
    const completed = await waitForCompletion('batch-1', run.runId);

    expect(completed.status).toBe('completed_with_errors');
    expect(completed.progress.totalCandidates).toBe(3);
    expect(completed.progress.attempted).toBe(3);
    expect(completed.progress.processed).toBe(2);
    expect(completed.progress.errors).toBe(1);
    expect(completed.progress.deferred).toBe(0);

    expect(twentyRequestMock).toHaveBeenCalledTimes(3);
    expect(upsertGiftStagingBatchMock).toHaveBeenCalled();
    {
      const [upsertRows, allowedIds, upsertOptions] = getLatestUpsertCall();
      expect(allowedIds).toBeInstanceOf(Set);
      expect(upsertOptions).toEqual({ trustIds: true });
      expectUpsertRowsToIncludeUpdate(upsertRows, 'stg-1', {
        processingStatus: 'processed',
        giftId: 'gift-1',
      });
      expectUpsertRowsToIncludeUpdate(upsertRows, 'stg-2', {
        processingStatus: 'processed',
        giftId: 'gift-2',
      });
    }
    expect(markProcessedByIdMock).not.toHaveBeenCalled();
    expect(processGiftMock).toHaveBeenCalledWith({
      stagingId: 'stg-3',
    });
    expect(updateStatusByIdMock).toHaveBeenCalled();
    {
      const statusCall = findUpdateStatusCall('stg-3');
      expect(statusCall).toBeDefined();
      if (!statusCall) {
        throw new Error('expected updateStatusById call for stg-3');
      }
      expect(statusCall[1]).toMatchObject({
        processingStatus: 'process_failed',
      });
      expect(statusCall[1]?.errorDetail).toEqual(
        expect.stringContaining(invalidRowMessage),
      );
    }
    expect(updateGiftBatchMock).toHaveBeenCalledWith(
      'batch-1',
      expect.objectContaining({
        status: 'processed_with_issues',
      }),
    );
  });

  it('fails run without split/retry when batch create response violates correlation contract', async () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'FUNDRAISING_BATCH_PROCESS_EXECUTOR_MODE') {
        return 'hybrid';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_ROW_DELAY_MS') {
        return '0';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_BATCH_DELAY_MS') {
        return '0';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_CHUNK_SIZE') {
        return '60';
      }
      return undefined;
    });

    service = new GiftBatchProcessingService(
      giftBatchService,
      giftStagingService,
      giftStagingProcessingService,
      twentyApiService,
      logger,
      configService,
    );

    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-4', status: 'open' } },
    });
    giftBatchService.updateGiftBatch.mockResolvedValue({});
    giftStagingService.updateStatusById.mockResolvedValue(undefined);

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-a',
          giftBatchId: 'batch-4',
          processingStatus: 'ready_for_process',
          donorId: 'person-a',
          amountMicros: 10_000_000,
          currencyCode: 'GBP',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-b',
          giftBatchId: 'batch-4',
          processingStatus: 'ready_for_process',
          donorId: 'person-b',
          amountMicros: 11_000_000,
          currencyCode: 'GBP',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    twentyApiService.request.mockResolvedValue({
      data: {
        createGifts: [{ id: 'gift-only-one' }],
      },
    });

    const run = await service.startRun('batch-4', {});
    const completed = await waitForCompletion('batch-4', run.runId);

    expect(completed.status).toBe('failed');
    expect(completed.progress.attempted).toBe(2);
    expect(completed.progress.errors).toBe(2);
    expect(completed.execution.splitOperations).toBe(0);
    expect(twentyRequestMock).toHaveBeenCalledTimes(1);
    expect(processGiftMock).not.toHaveBeenCalled();
    {
      const statusCallA = findUpdateStatusCall('stg-a');
      expect(statusCallA).toBeDefined();
      if (!statusCallA) {
        throw new Error('expected updateStatusById call for stg-a');
      }
      expect(statusCallA[1]).toMatchObject({
        processingStatus: 'process_failed',
      });
      expect(statusCallA[1]?.errorDetail).toEqual(
        expect.stringContaining('correlation_contract_failure'),
      );
    }
    {
      const statusCallB = findUpdateStatusCall('stg-b');
      expect(statusCallB).toBeDefined();
      if (!statusCallB) {
        throw new Error('expected updateStatusById call for stg-b');
      }
      expect(statusCallB[1]).toMatchObject({
        processingStatus: 'process_failed',
      });
      expect(statusCallB[1]?.errorDetail).toEqual(
        expect.stringContaining('correlation_contract_failure'),
      );
    }
    expect(updateGiftBatchMock).toHaveBeenCalledWith('batch-4', {
      status: 'process_failed',
    });
  });

  it('reports identity preflight and routing metrics for mixed hybrid paths', async () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'FUNDRAISING_BATCH_PROCESS_EXECUTOR_MODE') {
        return 'hybrid';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_ROW_DELAY_MS') {
        return '0';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_BATCH_DELAY_MS') {
        return '0';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_CHUNK_SIZE') {
        return '10';
      }
      return undefined;
    });

    service = new GiftBatchProcessingService(
      giftBatchService,
      giftStagingService,
      giftStagingProcessingService,
      twentyApiService,
      logger,
      configService,
    );

    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-2', status: 'open' } },
    });
    giftBatchService.updateGiftBatch.mockResolvedValue({});

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-batch',
          giftBatchId: 'batch-2',
          processingStatus: 'ready_for_process',
          donorId: 'person-1',
          amountMicros: 10_000_000,
          currencyCode: 'GBP',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-recurring',
          giftBatchId: 'batch-2',
          processingStatus: 'ready_for_process',
          donorId: 'person-2',
          recurringAgreementId: 'ra-1',
          amountMicros: 11_000_000,
          currencyCode: 'GBP',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
        {
          id: 'stg-unresolved',
          giftBatchId: 'batch-2',
          processingStatus: 'ready_for_process',
          processingDiagnostics: {
            identityResolution: {
              status: 'partial_match_review',
            },
          },
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    twentyApiService.request.mockResolvedValue({
      data: {
        createGifts: [{ id: 'gift-batch-1' }],
      },
    });

    giftStagingProcessingService.processGift
      .mockResolvedValueOnce({
        status: 'processed',
        stagingId: 'stg-recurring',
        giftId: 'gift-row-1',
      })
      .mockResolvedValueOnce({
        status: 'deferred',
        stagingId: 'stg-unresolved',
        reason: 'not_ready',
      });

    const run = await service.startRun('batch-2', {});
    const completed = await waitForCompletion('batch-2', run.runId);

    expect(completed.status).toBe('completed_with_errors');
    expect(completed.progress.totalCandidates).toBe(3);
    expect(completed.preflight.identityReadiness).toEqual({
      resolved: 2,
      unresolved: 1,
      insufficientIdentity: 0,
      partialReviewPending: 1,
    });
    expect(completed.execution).toEqual({
      batchPathProcessed: 1,
      rowFallbackProcessed: 1,
      rowFallbackErrors: 0,
      rowFallbackDeferred: 1,
      splitOperations: 0,
    });

    expect(twentyRequestMock).toHaveBeenCalledWith(
      'POST',
      '/batch/gifts',
      expect.any(Array),
      expect.any(String),
    );
    expect(processGiftMock).toHaveBeenCalledWith({
      stagingId: 'stg-recurring',
    });
    expect(processGiftMock).toHaveBeenCalledWith({
      stagingId: 'stg-unresolved',
    });
  });

  it('does not count batch-path rows as processed when staging writeback fails', async () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'FUNDRAISING_BATCH_PROCESS_EXECUTOR_MODE') {
        return 'hybrid';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_ROW_DELAY_MS') {
        return '0';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_BATCH_DELAY_MS') {
        return '0';
      }
      if (key === 'FUNDRAISING_BATCH_PROCESS_CHUNK_SIZE') {
        return '60';
      }
      return undefined;
    });

    service = new GiftBatchProcessingService(
      giftBatchService,
      giftStagingService,
      giftStagingProcessingService,
      twentyApiService,
      logger,
      configService,
    );

    giftBatchService.getGiftBatch.mockResolvedValue({
      data: { giftBatch: { id: 'batch-3', status: 'open' } },
    });
    giftBatchService.updateGiftBatch.mockResolvedValue({});

    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-1',
          giftBatchId: 'batch-3',
          processingStatus: 'ready_for_process',
          donorId: 'person-1',
          amountMicros: 10_000_000,
          currencyCode: 'GBP',
          autoProcess: false,
          giftAidRequested: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });

    twentyApiService.request.mockResolvedValue({
      data: {
        createGifts: [{ id: 'gift-1' }],
      },
    });
    giftStagingService.markProcessedById.mockResolvedValue(false);

    const run = await service.startRun('batch-3', {});
    const completed = await waitForCompletion('batch-3', run.runId);

    expect(completed.status).toBe('completed_with_errors');
    expect(completed.progress.processed).toBe(0);
    expect(completed.progress.errors).toBe(1);
    expect(completed.execution.batchPathProcessed).toBe(0);
    {
      const statusCall = findUpdateStatusCall('stg-1');
      expect(statusCall).toBeDefined();
      if (!statusCall) {
        throw new Error('expected updateStatusById call for stg-1');
      }
      expect(statusCall[1]).toMatchObject({
        processingStatus: 'process_failed',
      });
      expect(statusCall[1]?.errorDetail).toEqual(
        expect.stringContaining('writeback failed'),
      );
    }
  });
});
