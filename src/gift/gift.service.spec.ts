import { Logger } from '@nestjs/common';
import { GiftService } from './gift.service';
import { TwentyApiService } from '../twenty/twenty-api.service';
import { GiftStagingService } from '../gift-staging/gift-staging.service';
import * as giftValidation from './gift.validation';
import type { GiftCreatePayload } from './gift.validation';
import { NormalizedGiftCreatePayload } from './gift.types';
import { ReceiptPolicyService } from '../receipt/receipt-policy.service';
import { GiftAidClaimBatchService } from '../gift-aid/gift-aid-claim-batch.service';
import { GiftAidDeclarationService } from '../gift-aid/gift-aid-declaration.service';
import { GiftAidPolicyService } from '../gift-aid/gift-aid-policy.service';
import { PersonIdentityService } from '../identity-resolution/person-identity.service';

type GiftCreateResponseWithDiagnostics = {
  data?: {
    giftStaging?: {
      id?: string;
      autoProcess?: boolean;
      processingStatus?: string;
    };
  };
  meta: {
    stagedOnly?: boolean;
    processingDiagnostics: {
      processingEligibility: string;
      processingBlockers: unknown[];
      processingWarnings: unknown[];
      identityConfidence: string;
    };
  };
};

function expectProcessingDiagnosticsShape(
  diagnostics: GiftCreateResponseWithDiagnostics['meta']['processingDiagnostics'],
): void {
  expect(typeof diagnostics.processingEligibility).toBe('string');
  expect(Array.isArray(diagnostics.processingBlockers)).toBe(true);
  expect(Array.isArray(diagnostics.processingWarnings)).toBe(true);
  expect(typeof diagnostics.identityConfidence).toBe('string');
}

describe('GiftService - staging auto process', () => {
  let giftService: GiftService;
  let twentyApiService: jest.Mocked<TwentyApiService>;
  let giftStagingService: jest.Mocked<GiftStagingService>;
  let twentyRequestMock: jest.MockedFunction<TwentyApiService['request']>;
  let stageGiftMock: jest.MockedFunction<GiftStagingService['stageGift']>;
  let markProcessedMock: jest.MockedFunction<
    GiftStagingService['markProcessed']
  >;
  let isStagingEnabledMock: jest.MockedFunction<
    GiftStagingService['isEnabled']
  >;
  let updateStatusMock: jest.MockedFunction<
    GiftStagingService['updateStatusById']
  >;
  let resolveAutoProcessIntentMock: jest.MockedFunction<
    GiftStagingService['resolveAutoProcessIntent']
  >;
  let personIdentityService: jest.Mocked<PersonIdentityService>;
  let giftAidClaimBatchService: jest.Mocked<GiftAidClaimBatchService>;

  beforeEach(() => {
    twentyRequestMock = jest.fn();
    twentyApiService = {
      request: twentyRequestMock,
    } as unknown as jest.Mocked<TwentyApiService>;

    stageGiftMock = jest.fn();
    markProcessedMock = jest.fn();
    isStagingEnabledMock = jest.fn();
    updateStatusMock = jest.fn();
    resolveAutoProcessIntentMock = jest.fn();

    giftStagingService = {
      stageGift: stageGiftMock,
      markProcessed: markProcessedMock,
      isEnabled: isStagingEnabledMock,
      updateStatusById: updateStatusMock,
      resolveAutoProcessIntent: resolveAutoProcessIntentMock,
    } as unknown as jest.Mocked<GiftStagingService>;

    const receiptPolicyService = {
      applyReceiptMetadata: jest.fn(
        (value: NormalizedGiftCreatePayload) => value,
      ),
    } as unknown as jest.Mocked<ReceiptPolicyService>;
    giftAidClaimBatchService = {
      attachGiftToCurrentDraftIfClaimable: jest.fn().mockResolvedValue(undefined),
      refreshRelatedDraftBatchSummaries: jest.fn().mockResolvedValue(undefined),
      isSubmittedBatch: jest.fn().mockResolvedValue(false),
    } as unknown as jest.Mocked<GiftAidClaimBatchService>;
    const giftAidPolicyService = {
      normalizeGiftAidCapture: jest.fn(
        (value: NormalizedGiftCreatePayload) => value,
      ),
      applyGiftAidMetadata: jest.fn(
        async (value: NormalizedGiftCreatePayload) => value,
      ),
    } as unknown as jest.Mocked<GiftAidPolicyService>;
    const giftAidDeclarationService = {
      ensureDeclarationForPayload: jest.fn(
        async (value: NormalizedGiftCreatePayload) => value,
      ),
    } as unknown as jest.Mocked<GiftAidDeclarationService>;
    personIdentityService = {
      createPerson: jest.fn(),
      createPeopleBatch: jest.fn(),
      findExistingPersonMatch: jest.fn(),
      lookupDuplicateCandidates: jest.fn(),
    } as unknown as jest.Mocked<PersonIdentityService>;

    jest.spyOn(Logger.prototype, 'log').mockImplementation(jest.fn());
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(jest.fn());
    jest.spyOn(Logger.prototype, 'error').mockImplementation(jest.fn());

    giftService = new GiftService(
      twentyApiService,
      giftStagingService,
      receiptPolicyService,
      giftAidClaimBatchService,
      giftAidDeclarationService,
      giftAidPolicyService,
      personIdentityService,
    );

    resolveAutoProcessIntentMock.mockImplementation((payload) =>
      typeof payload.autoProcess === 'boolean' ? payload.autoProcess : false,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns staging acknowledgement when autoProcess is false', async () => {
    const sanitizedPayload = {
      amount: { currencyCode: 'GBP', amountMicros: 15_000_000 },
    } as GiftCreatePayload;
    jest
      .spyOn(giftValidation, 'validateCreateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    const preparedPayload: NormalizedGiftCreatePayload = {
      amount: { currencyCode: 'GBP', amountMicros: 15_000_000 },
      intakeSource: 'manual_ui',
      sourceFingerprint: 'fp-123',
      autoProcess: false,
    };

    jest
      .spyOn(
        giftService as unknown as {
          prepareGiftPayload: () => Promise<NormalizedGiftCreatePayload>;
        },
        'prepareGiftPayload',
      )
      .mockResolvedValue(preparedPayload);

    isStagingEnabledMock.mockReturnValue(true);
    stageGiftMock.mockResolvedValue({
      id: 'stg-123',
      autoProcess: false,
      processingStatus: 'pending',
      payload: preparedPayload,
    });

    const response = (await giftService.createGift(
      {},
    )) as GiftCreateResponseWithDiagnostics;

    expect(response).toMatchObject({
      data: {
        giftStaging: {
          id: 'stg-123',
          autoProcess: false,
          processingStatus: 'pending',
        },
      },
      meta: {
        stagedOnly: true,
      },
    });
    expect(response.meta).toHaveProperty('processingDiagnostics');
    expectProcessingDiagnosticsShape(response.meta.processingDiagnostics);

    expect(twentyRequestMock).not.toHaveBeenCalled();
    expect(markProcessedMock).not.toHaveBeenCalled();
    expect(updateStatusMock).not.toHaveBeenCalled();
    expect(
      giftAidClaimBatchService.attachGiftToCurrentDraftIfClaimable,
    ).not.toHaveBeenCalled();
  });

  it('processes gift immediately when autoProcess resolves true', async () => {
    const sanitizedPayload = {
      amount: { currencyCode: 'GBP', amountMicros: 20_000_000 },
    } as GiftCreatePayload;
    jest
      .spyOn(giftValidation, 'validateCreateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    const preparedPayload: NormalizedGiftCreatePayload = {
      amount: { currencyCode: 'GBP', amountMicros: 20_000_000 },
      intakeSource: 'manual_ui',
      sourceFingerprint: 'fp-456',
      autoProcess: true,
      donorId: 'person-99',
    };

    jest
      .spyOn(
        giftService as unknown as {
          prepareGiftPayload: () => Promise<NormalizedGiftCreatePayload>;
        },
        'prepareGiftPayload',
      )
      .mockResolvedValue(preparedPayload);

    isStagingEnabledMock.mockReturnValue(true);
    stageGiftMock.mockResolvedValue({
      id: 'stg-456',
      autoProcess: true,
      processingStatus: 'processing',
      payload: preparedPayload,
    });

    twentyRequestMock.mockResolvedValue({
      data: { createGift: { id: 'gift-789' } },
    });

    const response = (await giftService.createGift(
      {},
    )) as GiftCreateResponseWithDiagnostics;

    expect(response).toEqual({ data: { createGift: { id: 'gift-789' } } });
    expect(twentyRequestMock).toHaveBeenCalledWith(
      'POST',
      '/gifts',
      expect.any(Object),
      expect.any(String),
    );
    expect(markProcessedMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'stg-456',
        autoProcess: true,
        processingStatus: 'processing',
      }),
      'gift-789',
    );
    expect(updateStatusMock).not.toHaveBeenCalled();
    expect(
      giftAidClaimBatchService.attachGiftToCurrentDraftIfClaimable,
    ).toHaveBeenCalledWith('gift-789', preparedPayload);
  });

  it('updates dedupe status when diagnostics present', async () => {
    const sanitizedPayload = {
      amount: { currencyCode: 'GBP', amountMicros: 30_000_000 },
    } as GiftCreatePayload;
    jest
      .spyOn(giftValidation, 'validateCreateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    const preparedPayload: NormalizedGiftCreatePayload = {
      amount: { currencyCode: 'GBP', amountMicros: 30_000_000 },
      intakeSource: 'csv_import',
      sourceFingerprint: 'fp-789',
      autoProcess: false,
      dedupeDiagnostics: {
        matchType: 'email',
        matchedDonorId: 'person-42',
        matchedBy: 'email',
        confidence: 1,
      },
      donorId: 'person-42',
    };

    jest
      .spyOn(
        giftService as unknown as {
          prepareGiftPayload: () => Promise<NormalizedGiftCreatePayload>;
        },
        'prepareGiftPayload',
      )
      .mockResolvedValue(preparedPayload);

    isStagingEnabledMock.mockReturnValue(true);
    stageGiftMock.mockResolvedValue({
      id: 'stg-900',
      autoProcess: false,
      processingStatus: 'pending',
      payload: preparedPayload,
    });

    const response = (await giftService.createGift(
      {},
    )) as GiftCreateResponseWithDiagnostics;

    expect(response).toMatchObject({
      data: {
        giftStaging: {
          id: 'stg-900',
          autoProcess: false,
          processingStatus: 'pending',
        },
      },
      meta: {
        stagedOnly: true,
      },
    });
    expect(response.meta).toHaveProperty('processingDiagnostics');
    expectProcessingDiagnosticsShape(response.meta.processingDiagnostics);

    expect(updateStatusMock).toHaveBeenCalledWith('stg-900', {
      dedupeStatus: 'matched_existing',
    });
  });

  it('suppresses auto-process when eligibility is blocked', async () => {
    const sanitizedPayload = {
      amount: { currencyCode: 'GBP', amountMicros: 40_000_000 },
    } as GiftCreatePayload;
    jest
      .spyOn(giftValidation, 'validateCreateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    const preparedPayload: NormalizedGiftCreatePayload = {
      amount: { currencyCode: 'GBP', amountMicros: 40_000_000 },
      intakeSource: 'manual_ui',
      sourceFingerprint: 'fp-eligibility',
      autoProcess: true,
    };

    jest
      .spyOn(
        giftService as unknown as {
          prepareGiftPayload: () => Promise<NormalizedGiftCreatePayload>;
        },
        'prepareGiftPayload',
      )
      .mockResolvedValue(preparedPayload);

    isStagingEnabledMock.mockReturnValue(true);
    stageGiftMock.mockResolvedValue({
      id: 'stg-eligibility',
      autoProcess: false,
      processingStatus: 'pending',
      payload: preparedPayload,
    });

    const response = (await giftService.createGift(
      {},
    )) as GiftCreateResponseWithDiagnostics;

    expect(response).toMatchObject({
      data: {
        giftStaging: {
          id: 'stg-eligibility',
          autoProcess: false,
          processingStatus: 'pending',
        },
      },
      meta: {
        stagedOnly: true,
      },
    });
    expect(response.meta).toHaveProperty('processingDiagnostics');
    expectProcessingDiagnosticsShape(response.meta.processingDiagnostics);
    expect(twentyRequestMock).not.toHaveBeenCalled();
  });

  it('requires strong identity for medium-trust sources', async () => {
    const sanitizedPayload = {
      amount: { currencyCode: 'GBP', amountMicros: 45_000_000 },
    } as GiftCreatePayload;
    jest
      .spyOn(giftValidation, 'validateCreateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    const preparedPayload: NormalizedGiftCreatePayload = {
      amount: { currencyCode: 'GBP', amountMicros: 45_000_000 },
      intakeSource: 'stripe_webhook',
      sourceFingerprint: 'fp-medium',
      autoProcess: true,
      dedupeDiagnostics: {
        matchType: 'name',
        matchedDonorId: 'person-200',
        matchedBy: 'name',
        confidence: 0.5,
      },
      donorId: 'person-200',
    };

    jest
      .spyOn(
        giftService as unknown as {
          prepareGiftPayload: () => Promise<NormalizedGiftCreatePayload>;
        },
        'prepareGiftPayload',
      )
      .mockResolvedValue(preparedPayload);

    isStagingEnabledMock.mockReturnValue(true);
    stageGiftMock.mockResolvedValue({
      id: 'stg-medium',
      autoProcess: false,
      processingStatus: 'pending',
      payload: preparedPayload,
    });

    const response = (await giftService.createGift(
      {},
    )) as GiftCreateResponseWithDiagnostics;

    expect(response).toMatchObject({
      data: {
        giftStaging: {
          id: 'stg-medium',
          autoProcess: false,
          processingStatus: 'pending',
        },
      },
      meta: {
        stagedOnly: true,
      },
    });
    expect(response.meta).toHaveProperty('processingDiagnostics');
    expectProcessingDiagnosticsShape(response.meta.processingDiagnostics);
    expect(twentyRequestMock).not.toHaveBeenCalled();
  });

  it('blocks processing when recurring intent lacks agreement id', async () => {
    const sanitizedPayload = {
      amount: { currencyCode: 'GBP', amountMicros: 55_000_000 },
    } as GiftCreatePayload;
    jest
      .spyOn(giftValidation, 'validateCreateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    const preparedPayload: NormalizedGiftCreatePayload = {
      amount: { currencyCode: 'GBP', amountMicros: 55_000_000 },
      intakeSource: 'manual_ui',
      sourceFingerprint: 'fp-recurring',
      autoProcess: true,
      giftIntent: 'recurring',
      donorId: 'person-recurring',
    };

    jest
      .spyOn(
        giftService as unknown as {
          prepareGiftPayload: () => Promise<NormalizedGiftCreatePayload>;
        },
        'prepareGiftPayload',
      )
      .mockResolvedValue(preparedPayload);

    isStagingEnabledMock.mockReturnValue(true);
    stageGiftMock.mockResolvedValue({
      id: 'stg-recurring',
      autoProcess: false,
      processingStatus: 'pending',
      payload: preparedPayload,
    });

    const response = (await giftService.createGift(
      {},
    )) as GiftCreateResponseWithDiagnostics;

    expect(response).toMatchObject({
      data: {
        giftStaging: {
          id: 'stg-recurring',
          autoProcess: false,
          processingStatus: 'pending',
        },
      },
      meta: {
        stagedOnly: true,
      },
    });
    expect(response.meta).toHaveProperty('processingDiagnostics');
    expectProcessingDiagnosticsShape(response.meta.processingDiagnostics);
    expect(twentyRequestMock).not.toHaveBeenCalled();
  });

  it('auto-processes low-trust gifts when identity is strong', async () => {
    const sanitizedPayload = {
      amount: { currencyCode: 'GBP', amountMicros: 60_000_000 },
    } as GiftCreatePayload;
    jest
      .spyOn(giftValidation, 'validateCreateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    const preparedPayload: NormalizedGiftCreatePayload = {
      amount: { currencyCode: 'GBP', amountMicros: 60_000_000 },
      intakeSource: 'csv_import',
      sourceFingerprint: 'fp-low-trust-strong',
      autoProcess: true,
      dedupeDiagnostics: {
        matchType: 'email',
        matchedDonorId: 'person-strong',
        matchedBy: 'email',
        confidence: 1,
      },
      donorId: 'person-strong',
    };

    jest
      .spyOn(
        giftService as unknown as {
          prepareGiftPayload: () => Promise<NormalizedGiftCreatePayload>;
        },
        'prepareGiftPayload',
      )
      .mockResolvedValue(preparedPayload);

    isStagingEnabledMock.mockReturnValue(true);
    stageGiftMock.mockResolvedValue({
      id: 'stg-low-trust-strong',
      autoProcess: true,
      processingStatus: 'processing',
      payload: preparedPayload,
    });

    twentyRequestMock.mockResolvedValue({
      data: { createGift: { id: 'gift-strong' } },
    });

    const response = await giftService.createGift({});

    expect(response).toEqual({ data: { createGift: { id: 'gift-strong' } } });
    expect(twentyRequestMock).toHaveBeenCalledWith(
      'POST',
      '/gifts',
      expect.any(Object),
      expect.any(String),
    );
  });

  it('passes appealId through to the Twenty API payload when present', async () => {
    const sanitizedPayload = {
      amount: { currencyCode: 'GBP', amountMicros: 25_000_000 },
      appealId: 'apl-123',
    } as GiftCreatePayload;

    jest
      .spyOn(giftValidation, 'validateCreateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    const preparedPayload: NormalizedGiftCreatePayload = {
      amount: { currencyCode: 'GBP', amountMicros: 25_000_000 },
      appealId: 'apl-123',
      autoProcess: true,
    };

    jest
      .spyOn(
        giftService as unknown as {
          prepareGiftPayload: () => Promise<NormalizedGiftCreatePayload>;
        },
        'prepareGiftPayload',
      )
      .mockResolvedValue(preparedPayload);

    isStagingEnabledMock.mockReturnValue(false);
    twentyRequestMock.mockResolvedValue({
      data: { createGift: { id: 'gift-appeal' } },
    });

    await giftService.createGift({});

    expect(twentyRequestMock).toHaveBeenCalledWith(
      'POST',
      '/gifts',
      expect.objectContaining({ appealId: 'apl-123' }),
      expect.any(String),
    );
  });

  it('refreshes related draft batch summaries when gift aid status changes on update', async () => {
    const sanitizedPayload = {
      giftAidStatus: 'needs_review',
    } as giftValidation.GiftUpdatePayload;
    jest
      .spyOn(giftValidation, 'validateUpdateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    twentyRequestMock
      .mockResolvedValueOnce({
        data: { gift: { id: 'gift-1', giftAidClaimBatchId: 'batch-1' } },
      })
      .mockResolvedValueOnce({
        data: { updateGift: { id: 'gift-1' } },
      })
      .mockResolvedValueOnce({
        data: { gift: { id: 'gift-1', giftAidClaimBatchId: 'batch-1' } },
      });

    const response = await giftService.updateGift('gift-1', {
      giftAidStatus: 'needs_review',
    });

    expect(response).toEqual({ data: { updateGift: { id: 'gift-1' } } });
    expect(twentyRequestMock).toHaveBeenNthCalledWith(
      1,
      'GET',
      '/gifts/gift-1',
      undefined,
      expect.any(String),
    );
    expect(twentyRequestMock).toHaveBeenNthCalledWith(
      2,
      'PATCH',
      '/gifts/gift-1',
      { giftAidStatus: 'needs_review' },
      expect.any(String),
    );
    expect(twentyRequestMock).toHaveBeenNthCalledWith(
      3,
      'GET',
      '/gifts/gift-1',
      undefined,
      expect.any(String),
    );
    expect(
      giftAidClaimBatchService.refreshRelatedDraftBatchSummaries,
    ).toHaveBeenCalledWith(['batch-1', 'batch-1']);
  });

  it('translates Gift Aid list params into a Twenty filter query', async () => {
    twentyRequestMock.mockResolvedValueOnce({
      data: { gifts: [] },
    });

    await giftService.listGifts({
      giftAidClaimBatchId: 'batch-1',
      giftAidStatus: 'needs_review',
      limit: 25,
      sort: 'giftDate:desc',
    });

    const [, path] = twentyRequestMock.mock.calls[0];
    const decodedPath = decodeURIComponent(path);

    expect(decodedPath).toContain('/gifts?');
    expect(decodedPath).toContain('limit=25');
    expect(decodedPath).toContain('sort=giftDate:desc');
    expect(decodedPath).toContain(
      'filter=giftAidClaimBatchId[eq]:"batch-1",giftAidStatus[eq]:"needs_review"',
    );
    expect(decodedPath).not.toContain('giftAidClaimBatchId=');
    expect(decodedPath).not.toContain('giftAidStatus=');
  });

  it('preserves an existing filter when adding Gift Aid list filters', async () => {
    twentyRequestMock.mockResolvedValueOnce({
      data: { gifts: [] },
    });

    await giftService.listGifts({
      filter: 'receiptStatus[eq]:"pending"',
      giftAidClaimBatchId: 'batch-1',
    });

    const [, path] = twentyRequestMock.mock.calls[0];
    const decodedPath = decodeURIComponent(path);

    expect(decodedPath).toContain(
      'filter=receiptStatus[eq]:"pending",giftAidClaimBatchId[eq]:"batch-1"',
    );
  });

  it('blocks Gift Aid field edits when the gift belongs to a submitted batch', async () => {
    const sanitizedPayload = {
      giftAidStatus: 'needs_review',
    } as giftValidation.GiftUpdatePayload;
    jest
      .spyOn(giftValidation, 'validateUpdateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    twentyRequestMock.mockResolvedValueOnce({
      data: { gift: { id: 'gift-1', giftAidClaimBatchId: 'batch-submitted' } },
    });
    giftAidClaimBatchService.isSubmittedBatch.mockResolvedValueOnce(true);

    await expect(
      giftService.updateGift('gift-1', { giftAidStatus: 'needs_review' }),
    ).rejects.toThrow(
      'Gift Aid fields cannot be changed once a gift belongs to a submitted claim batch',
    );

    expect(twentyRequestMock).toHaveBeenCalledTimes(1);
    expect(
      giftAidClaimBatchService.refreshRelatedDraftBatchSummaries,
    ).not.toHaveBeenCalled();
  });

  it('refreshes related draft batch summaries when a gift is removed from a draft batch', async () => {
    const sanitizedPayload = {
      giftAidClaimBatchId: null,
    } as giftValidation.GiftUpdatePayload;
    jest
      .spyOn(giftValidation, 'validateUpdateGiftPayload')
      .mockReturnValue(sanitizedPayload);

    twentyRequestMock
      .mockResolvedValueOnce({
        data: { gift: { id: 'gift-1', giftAidClaimBatchId: 'batch-1' } },
      })
      .mockResolvedValueOnce({
        data: { updateGift: { id: 'gift-1' } },
      })
      .mockResolvedValueOnce({
        data: { gift: { id: 'gift-1' } },
      });

    const response = await giftService.updateGift('gift-1', {
      giftAidClaimBatchId: null,
    });

    expect(response).toEqual({ data: { updateGift: { id: 'gift-1' } } });
    expect(twentyRequestMock).toHaveBeenNthCalledWith(
      2,
      'PATCH',
      '/gifts/gift-1',
      { giftAidClaimBatchId: null },
      expect.any(String),
    );
    expect(
      giftAidClaimBatchService.refreshRelatedDraftBatchSummaries,
    ).toHaveBeenCalledWith(['batch-1', undefined]);
  });
});
