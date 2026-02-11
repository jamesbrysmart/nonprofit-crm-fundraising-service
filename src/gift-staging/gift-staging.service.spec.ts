import { ConfigService } from '@nestjs/config';
import {
  GiftStagingService,
  GiftStagingListResult,
} from './gift-staging.service';
import { StructuredLoggerService } from '../logging/structured-logger.service';
import { TwentyApiService } from '../twenty/twenty-api.service';
import { GiftStagingApiClient } from './api-client/gift-staging.api-client';

describe('GiftStagingService', () => {
  let configService: jest.Mocked<ConfigService>;
  let logger: jest.Mocked<StructuredLoggerService>;
  let twentyApiService: jest.Mocked<TwentyApiService>;
  let apiClient: GiftStagingApiClient;
  let configGetMock: jest.MockedFunction<ConfigService['get']>;
  let requestMock: jest.MockedFunction<TwentyApiService['request']>;

  beforeEach(() => {
    configGetMock = jest.fn();
    configService = {
      get: configGetMock,
    } as unknown as jest.Mocked<ConfigService>;

    logger = {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as jest.Mocked<StructuredLoggerService>;

    requestMock = jest.fn();
    twentyApiService = {
      request: requestMock,
    } as unknown as jest.Mocked<TwentyApiService>;

    apiClient = new GiftStagingApiClient(twentyApiService);
  });

  const createService = (enabled: boolean) => {
    configGetMock.mockImplementation((key: string) => {
      if (key === 'FUNDRAISING_ENABLE_GIFT_STAGING') {
        return enabled ? 'true' : 'false';
      }
      if (key === 'FUNDRAISING_STAGING_AUTO_PROCESS_DEFAULT') {
        return 'true';
      }
      return undefined;
    });

    return new GiftStagingService(
      configService,
      logger,
      twentyApiService,
      apiClient,
    );
  };

  it('returns empty result when staging disabled', async () => {
    const service = createService(false);

    const result = await service.listGiftStaging({});

    expect(result).toEqual({
      data: [],
      meta: { hasMore: false },
    });
    expect(requestMock).not.toHaveBeenCalled();
  });

  it('maps records from API response', async () => {
    const service = createService(true);

    requestMock.mockResolvedValue({
      data: {
        giftStagings: [
          {
            id: 'stg-1',
            processingStatus: 'ready_for_process',
            validationStatus: 'passed',
            dedupeStatus: 'passed',
            createdAt: '2025-10-08T12:00:00Z',
            updatedAt: '2025-10-08T12:10:00Z',
            amount: { amountMicros: 123_450_000, currencyCode: 'GBP' },
            intakeSource: 'manual_ui',
            sourceFingerprint: 'fp-1',
            externalId: 'ext-1',
            giftBatchId: 'batch-1',
            autoProcess: false,
            paymentMethod: 'card',
            giftDate: '2025-10-08',
            giftAidEligible: true,
            donorId: 'person-1',
            rawPayload: { foo: 'bar' },
            processingDiagnostics: {
              processingEligibility: 'eligible',
              processingBlockers: [],
              processingWarnings: ['payment_method_missing'],
              identityConfidence: 'explicit',
            },
          },
        ],
        pageInfo: {
          hasNextPage: true,
          endCursor: 'cursor-2',
        },
      },
    });

    const result = await service.listGiftStaging({ limit: 10 });

    const path = requestMock.mock.calls[0]?.[1] as string;
    const url = new URL(path, 'http://localhost');

    expect(result.meta).toEqual({
      hasMore: true,
      nextCursor: 'cursor-2',
    });
    expect(url.pathname).toBe('/giftStagings');
    expect(url.searchParams.get('limit')).toBe('10');

    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toMatchObject({
      id: 'stg-1',
      createdAt: '2025-10-08T12:00:00Z',
      updatedAt: '2025-10-08T12:10:00Z',
      processingStatus: 'ready_for_process',
      validationStatus: 'passed',
      dedupeStatus: 'passed',
      intakeSource: 'manual_ui',
      sourceFingerprint: 'fp-1',
      externalId: 'ext-1',
      giftBatchId: 'batch-1',
      autoProcess: false,
      amountMicros: 123_450_000,
      currencyCode: 'GBP',
      giftDate: '2025-10-08',
      paymentMethod: 'card',
      giftAidEligible: true,
      donorId: 'person-1',
      rawPayloadAvailable: true,
      processingDiagnostics: {
        processingEligibility: 'eligible',
        processingBlockers: [],
        processingWarnings: ['payment_method_missing'],
        identityConfidence: 'explicit',
      },
    });
  });

  it('applies filters and sorting', async () => {
    const service = createService(true);

    requestMock.mockResolvedValue({
      data: {
        giftStagings: [
          {
            id: 'stg-1',
            processingStatus: 'ready_for_process',
            validationStatus: 'passed',
            dedupeStatus: 'passed',
            createdAt: '2025-10-08T12:00:00Z',
            amount: { amountMicros: 2_000_000, currencyCode: 'GBP' },
            intakeSource: 'manual_ui',
            externalId: 'match-me',
          },
          {
            id: 'stg-2',
            processingStatus: 'process_failed',
            validationStatus: 'passed',
            dedupeStatus: 'passed',
            createdAt: '2025-10-08T11:00:00Z',
            amount: { amountMicros: 1_000_000, currencyCode: 'GBP' },
            intakeSource: 'stripe_webhook',
            externalId: 'no-match',
            errorDetail: 'network error',
          },
        ],
      },
    });

    const result: GiftStagingListResult = await service.listGiftStaging({
      statuses: ['process_failed'],
      intakeSources: ['stripe_webhook'],
      search: 'does-not-exist',
      cursor: 'cursor-1',
      sort: 'amount.amountMicros:asc',
      recurringAgreementId: 'ra-1',
      giftBatchId: 'batch-1',
    });

    const path = requestMock.mock.calls[0]?.[1] as string;
    const url = new URL(path, 'http://localhost');

    expect(result.data).toHaveLength(2);
    expect(result.data.map((item) => item.id)).toEqual(['stg-1', 'stg-2']);
    expect(result.data[1].errorDetail).toBe('network error');
    expect(url.pathname).toBe('/giftStagings');
    expect(url.searchParams.get('starting_after')).toBe('cursor-1');
    expect(url.searchParams.get('order_by')).toBe(
      'amount.amountMicros[AscNullsFirst]',
    );
    expect(url.searchParams.get('filter')).toBe(
      'processingStatus[in]:["process_failed"],intakeSource[in]:["stripe_webhook"],recurringAgreementId[eq]:"ra-1",giftBatchId[eq]:"batch-1",or(externalId[ilike]:"%does-not-exist%",sourceFingerprint[ilike]:"%does-not-exist%",donorFirstName[ilike]:"%does-not-exist%",donorLastName[ilike]:"%does-not-exist%",donorEmail[ilike]:"%does-not-exist%",organizationName[ilike]:"%does-not-exist%")',
    );
  });

  it('patches staging rows via batch endpoint with id filter', async () => {
    const service = createService(true);

    requestMock.mockResolvedValue({
      data: {
        updateGiftStagings: [{ id: 'stg-1' }, { id: 'stg-2' }],
      },
    });

    const result = await service.patchGiftStagingBatchByIds(
      [' stg-1 ', 'stg-2', 'stg-1'],
      { notes: 'bulk-note', processingStatus: 'ready_for_process' },
    );

    expect(result).toEqual({
      requestedCount: 2,
      updatedCount: 2,
    });

    expect(requestMock).toHaveBeenCalledWith(
      'PATCH',
      '/batch/giftStagings?filter=id%5Bin%5D%3A%5B%22stg-1%22%2C%22stg-2%22%5D',
      {
        notes: 'bulk-note',
        processingStatus: 'ready_for_process',
      },
      'GiftStagingService',
    );
  });

  it('rejects batch patch when ids are empty', async () => {
    const service = createService(true);

    await expect(
      service.patchGiftStagingBatchByIds([], { notes: 'x' }),
    ).rejects.toThrow('stagingIds must include at least one id');
    expect(requestMock).not.toHaveBeenCalled();
  });

  it('rejects batch patch when ids exceed 60', async () => {
    const service = createService(true);
    const ids = Array.from({ length: 61 }, (_, index) => `stg-${index + 1}`);

    await expect(
      service.patchGiftStagingBatchByIds(ids, { notes: 'x' }),
    ).rejects.toThrow('stagingIds must include at most 60 ids per batch update');
    expect(requestMock).not.toHaveBeenCalled();
  });

  it('rejects batch patch when payload is empty', async () => {
    const service = createService(true);

    await expect(
      service.patchGiftStagingBatchByIds(['stg-1'], {}),
    ).rejects.toThrow('batch update payload cannot be empty');
    expect(requestMock).not.toHaveBeenCalled();
  });

  it('preserves explicit null clears in patch payloads', async () => {
    const service = createService(true);
    requestMock.mockResolvedValue({});

    await service.patchGiftStagingById('stg-1', {
      errorDetail: null,
      dedupeStatus: 'pending',
    });

    expect(requestMock).toHaveBeenCalledWith(
      'PATCH',
      '/giftStagings/stg-1',
      {
        errorDetail: null,
        dedupeStatus: 'pending',
      },
      'GiftStagingApiClient',
    );
  });

  it('upserts per-row staging updates via batch create with upsert', async () => {
    const service = createService(true);

    requestMock
      .mockResolvedValueOnce({
        data: {
          giftStagings: [{ id: 'stg-1' }, { id: 'stg-2' }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          createGiftStagings: [{ id: 'stg-1' }, { id: 'stg-2' }],
        },
      });

    const result = await service.upsertGiftStagingBatch([
      {
        id: 'stg-1',
        updates: {
          donorId: 'person-1',
          dedupeStatus: 'matched_existing',
        },
      },
      {
        id: 'stg-2',
        updates: {
          donorId: 'person-2',
          dedupeStatus: 'matched_existing',
        },
      },
    ]);

    expect(result).toEqual({
      requestedCount: 2,
      upsertedCount: 2,
      upsertedIds: ['stg-1', 'stg-2'],
    });

    expect(requestMock).toHaveBeenNthCalledWith(
      1,
      'GET',
      '/giftStagings?limit=2&filter=id%5Bin%5D%3A%5B%22stg-1%22%2C%22stg-2%22%5D',
      undefined,
      'GiftStagingApiClient',
    );
    expect(requestMock).toHaveBeenNthCalledWith(
      2,
      'POST',
      '/batch/giftStagings?upsert=true',
      [
        {
          id: 'stg-1',
          donorId: 'person-1',
          dedupeStatus: 'matched_existing',
        },
        {
          id: 'stg-2',
          donorId: 'person-2',
          dedupeStatus: 'matched_existing',
        },
      ],
      'GiftStagingService',
    );
  });

  it('rejects upsert when any id is not present before write', async () => {
    const service = createService(true);

    requestMock.mockResolvedValue({
      data: {
        giftStagings: [{ id: 'stg-1' }],
      },
    });

    await expect(
      service.upsertGiftStagingBatch([
        {
          id: 'stg-1',
          updates: { notes: 'ok' },
        },
        {
          id: 'stg-2',
          updates: { notes: 'missing' },
        },
      ]),
    ).rejects.toThrow(
      'batch upsert refused: missing gift staging id(s): stg-2',
    );
    expect(requestMock).toHaveBeenCalledTimes(1);
  });

  it('skips pre-check read in trustIds mode with allowed id set', async () => {
    const service = createService(true);

    requestMock.mockResolvedValue({
      data: {
        createGiftStagings: [{ id: 'stg-1' }, { id: 'stg-2' }],
      },
    });

    const result = await service.upsertGiftStagingBatch(
      [
        {
          id: 'stg-1',
          updates: { notes: 'note-1' },
        },
        {
          id: 'stg-2',
          updates: { notes: 'note-2' },
        },
      ],
      new Set(['stg-1', 'stg-2']),
      { trustIds: true },
    );

    expect(result).toEqual({
      requestedCount: 2,
      upsertedCount: 2,
      upsertedIds: ['stg-1', 'stg-2'],
    });
    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(requestMock).toHaveBeenCalledWith(
      'POST',
      '/batch/giftStagings?upsert=true',
      [
        { id: 'stg-1', notes: 'note-1' },
        { id: 'stg-2', notes: 'note-2' },
      ],
      'GiftStagingService',
    );
  });

  it('rejects trustIds mode when allowed id set is missing', async () => {
    const service = createService(true);

    await expect(
      service.upsertGiftStagingBatch(
        [
          {
            id: 'stg-1',
            updates: { notes: 'note-1' },
          },
        ],
        undefined,
        { trustIds: true },
      ),
    ).rejects.toThrow('trustIds mode requires an allowed id set');
    expect(requestMock).not.toHaveBeenCalled();
  });

  it('rejects upsert when response ids do not match requested ids', async () => {
    const service = createService(true);

    requestMock
      .mockResolvedValueOnce({
        data: {
          giftStagings: [{ id: 'stg-1' }, { id: 'stg-2' }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          createGiftStagings: [{ id: 'stg-1' }, { id: 'stg-x' }],
        },
      });

    await expect(
      service.upsertGiftStagingBatch([
        {
          id: 'stg-1',
          updates: { notes: 'a' },
        },
        {
          id: 'stg-2',
          updates: { notes: 'b' },
        },
      ]),
    ).rejects.toThrow('batch upsert response missing requested id "stg-2"');
  });

  it('preserves explicit null clears in updateGiftStagingPayload', async () => {
    const service = createService(true);

    requestMock
      .mockResolvedValueOnce({
        data: {
          giftStaging: {
            id: 'stg-1',
            amount: { amountMicros: 1_000_000, currencyCode: 'GBP' },
            giftBatchId: 'batch-1',
            rawPayload: {
              amount: { amountMicros: 1_000_000, currencyCode: 'GBP' },
              giftBatchId: 'batch-1',
              processingDiagnostics: { previous: true },
            },
            processingDiagnostics: { previous: true },
          },
        },
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        data: {
          giftStaging: {
            id: 'stg-1',
            amount: { amountMicros: 1_000_000, currencyCode: 'GBP' },
            giftBatchId: null,
            processingDiagnostics: null,
          },
        },
      });

    await service.updateGiftStagingPayload('stg-1', {
      giftBatchId: null,
      processingDiagnostics: null,
      errorDetail: null,
    });

    expect(requestMock).toHaveBeenNthCalledWith(
      2,
      'PATCH',
      '/giftStagings/stg-1',
      expect.objectContaining({
        giftBatchId: null,
        processingDiagnostics: null,
        errorDetail: null,
      }),
      'GiftStagingApiClient',
    );
  });
});
