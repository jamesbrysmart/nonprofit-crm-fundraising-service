import { GiftAidClaimBatchService } from './gift-aid-claim-batch.service';
import { TwentyApiService } from '../twenty/twenty-api.service';
import { NormalizedGiftCreatePayload } from '../gift/gift.types';
import { ConflictException, Logger } from '@nestjs/common';

describe('GiftAidClaimBatchService', () => {
  let service: GiftAidClaimBatchService;
  let twentyApiService: jest.Mocked<TwentyApiService>;
  let requestMock: jest.MockedFunction<TwentyApiService['request']>;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(jest.fn());
    requestMock = jest.fn();
    twentyApiService = {
      request: requestMock,
    } as unknown as jest.Mocked<TwentyApiService>;

    service = new GiftAidClaimBatchService(twentyApiService);
  });

  it('does nothing when the gift is not claimable', async () => {
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      giftAidStatus: 'needs_review',
    };

    await service.attachGiftToCurrentDraftIfClaimable('gift-1', payload);

    expect(requestMock).not.toHaveBeenCalled();
  });

  it('returns the current draft batch without creating one', async () => {
    requestMock.mockResolvedValueOnce({
      data: { giftAidClaimBatches: [{ id: 'batch-1', status: 'draft' }] },
    });

    const result = await service.getCurrentDraftBatch();

    expect(result).toEqual({ id: 'batch-1', status: 'draft' });
    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(requestMock).toHaveBeenCalledWith(
      'GET',
      expect.stringContaining('/giftAidClaimBatches'),
      undefined,
      GiftAidClaimBatchService.name,
    );
  });

  it('creates a draft batch, attaches the gift, and refreshes totals', async () => {
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 25_000_000, currencyCode: 'GBP' },
      giftAidStatus: 'claimable',
    };

    requestMock
      .mockResolvedValueOnce({
        data: { giftAidClaimBatches: [] },
      })
      .mockResolvedValueOnce({
        data: { createGiftAidClaimBatch: { id: 'batch-1', status: 'draft' } },
      })
      .mockResolvedValueOnce({
        data: { gift: { id: 'gift-1' } },
      })
      .mockResolvedValueOnce({
        data: { updateGift: { id: 'gift-1' } },
      })
      .mockResolvedValueOnce({
        data: {
          gifts: [
            {
              id: 'gift-1',
              amount: { amountMicros: 25_000_000, currencyCode: 'GBP' },
              giftAidStatus: 'claimable',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { updateGiftAidClaimBatch: { id: 'batch-1' } },
      });

    await service.attachGiftToCurrentDraftIfClaimable('gift-1', payload);

    expect(requestMock).toHaveBeenNthCalledWith(
      1,
      'GET',
      expect.stringContaining('/giftAidClaimBatches'),
      undefined,
      GiftAidClaimBatchService.name,
    );
    expect(requestMock).toHaveBeenNthCalledWith(
      2,
      'POST',
      '/giftAidClaimBatches',
      expect.objectContaining({
        status: 'draft',
        giftCount: 0,
      }),
      GiftAidClaimBatchService.name,
    );
    expect(requestMock).toHaveBeenNthCalledWith(
      3,
      'GET',
      '/gifts/gift-1',
      undefined,
      GiftAidClaimBatchService.name,
    );
    expect(requestMock).toHaveBeenNthCalledWith(
      4,
      'PATCH',
      '/gifts/gift-1',
      { giftAidClaimBatchId: 'batch-1' },
      GiftAidClaimBatchService.name,
    );
    expect(requestMock).toHaveBeenNthCalledWith(
      5,
      'GET',
      expect.stringContaining('/gifts'),
      undefined,
      GiftAidClaimBatchService.name,
    );
    expect(requestMock).toHaveBeenNthCalledWith(
      6,
      'PATCH',
      '/giftAidClaimBatches/batch-1',
      {
        giftCount: 1,
        hasBlockingIssues: false,
        blockingIssueCount: 0,
        totalAmount: {
          amountMicros: 25_000_000,
          currencyCode: 'GBP',
        },
      },
      GiftAidClaimBatchService.name,
    );
  });

  it('reuses an existing draft batch without creating a new one', async () => {
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 12_000_000, currencyCode: 'GBP' },
      giftAidStatus: 'claimable',
    };

    requestMock
      .mockResolvedValueOnce({
        data: { giftAidClaimBatches: [{ id: 'batch-1', status: 'draft' }] },
      })
      .mockResolvedValueOnce({
        data: { gift: { id: 'gift-1' } },
      })
      .mockResolvedValueOnce({
        data: { updateGift: { id: 'gift-1' } },
      })
      .mockResolvedValueOnce({
        data: {
          gifts: [
            {
              id: 'gift-1',
              amount: { amountMicros: 12_000_000, currencyCode: 'GBP' },
              giftAidStatus: 'claimable',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { updateGiftAidClaimBatch: { id: 'batch-1' } },
      });

    await service.attachGiftToCurrentDraftIfClaimable('gift-1', payload);

    expect(requestMock).not.toHaveBeenCalledWith(
      'POST',
      '/giftAidClaimBatches',
      expect.anything(),
      GiftAidClaimBatchService.name,
    );
  });

  it('skips attachment when the gift is already linked to a batch', async () => {
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 25_000_000, currencyCode: 'GBP' },
      giftAidStatus: 'claimable',
    };

    requestMock
      .mockResolvedValueOnce({
        data: { giftAidClaimBatches: [{ id: 'batch-1', status: 'draft' }] },
      })
      .mockResolvedValueOnce({
        data: { gift: { id: 'gift-1', giftAidClaimBatchId: 'batch-1' } },
      })
      .mockResolvedValueOnce({
        data: {
          gifts: [
            {
              id: 'gift-1',
              amount: { amountMicros: 25_000_000, currencyCode: 'GBP' },
              giftAidStatus: 'claimable',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { updateGiftAidClaimBatch: { id: 'batch-1' } },
      });

    await service.attachGiftToCurrentDraftIfClaimable('gift-1', payload);

    expect(requestMock).not.toHaveBeenCalledWith(
      'PATCH',
      '/gifts/gift-1',
      { giftAidClaimBatchId: 'batch-1' },
      GiftAidClaimBatchService.name,
    );
  });

  it('warns when multiple draft batches exist and uses the first match', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn');
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 5_000_000, currencyCode: 'GBP' },
      giftAidStatus: 'claimable',
    };

    requestMock
      .mockResolvedValueOnce({
        data: {
          giftAidClaimBatches: [
            { id: 'batch-1', status: 'draft' },
            { id: 'batch-2', status: 'draft' },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { gift: { id: 'gift-1' } },
      })
      .mockResolvedValueOnce({
        data: { updateGift: { id: 'gift-1' } },
      })
      .mockResolvedValueOnce({
        data: {
          gifts: [
            {
              id: 'gift-1',
              amount: { amountMicros: 5_000_000, currencyCode: 'GBP' },
              giftAidStatus: 'claimable',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { updateGiftAidClaimBatch: { id: 'batch-1' } },
      });

    await service.attachGiftToCurrentDraftIfClaimable('gift-1', payload);

    expect(warnSpy).toHaveBeenCalled();
    expect(requestMock).toHaveBeenCalledWith(
      'PATCH',
      '/gifts/gift-1',
      { giftAidClaimBatchId: 'batch-1' },
      GiftAidClaimBatchService.name,
    );
  });

  it('marks the draft batch as blocked when linked gifts are not claimable', async () => {
    requestMock
      .mockResolvedValueOnce({
        data: {
          gifts: [
            {
              id: 'gift-1',
              amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
              giftAidStatus: 'claimable',
            },
            {
              id: 'gift-2',
              amount: { amountMicros: 8_000_000, currencyCode: 'GBP' },
              giftAidStatus: 'needs_review',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { updateGiftAidClaimBatch: { id: 'batch-1' } },
      });

    await service.refreshDraftBatchSummary('batch-1');

    expect(requestMock).toHaveBeenNthCalledWith(
      2,
      'PATCH',
      '/giftAidClaimBatches/batch-1',
      {
        giftCount: 2,
        hasBlockingIssues: true,
        blockingIssueCount: 1,
        totalAmount: {
          amountMicros: 18_000_000,
          currencyCode: 'GBP',
        },
      },
      GiftAidClaimBatchService.name,
    );
  });

  it('submits a clean draft batch and creates the next draft', async () => {
    requestMock
      .mockResolvedValueOnce({
        data: {
          giftAidClaimBatch: {
            id: 'batch-1',
            status: 'draft',
            hasBlockingIssues: false,
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          gifts: [
            {
              id: 'gift-1',
              amount: { amountMicros: 25_000_000, currencyCode: 'GBP' },
              giftAidStatus: 'claimable',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { updateGiftAidClaimBatch: { id: 'batch-1' } },
      })
      .mockResolvedValueOnce({
        data: {
          giftAidClaimBatch: {
            id: 'batch-1',
            status: 'draft',
            hasBlockingIssues: false,
          },
        },
      })
      .mockResolvedValueOnce({
        data: { updateGiftAidClaimBatch: { id: 'batch-1' } },
      })
      .mockResolvedValueOnce({
        data: {
          giftAidClaimBatch: {
            id: 'batch-1',
            status: 'submitted',
            submittedAt: '2026-03-26T12:00:00.000Z',
          },
        },
      })
      .mockResolvedValueOnce({
        data: { giftAidClaimBatches: [] },
      })
      .mockResolvedValueOnce({
        data: { createGiftAidClaimBatch: { id: 'batch-2', status: 'draft' } },
      });

    const result = await service.submitBatch('batch-1');

    expect(result.submittedBatch.id).toBe('batch-1');
    expect(result.submittedBatch.status).toBe('submitted');
    expect(result.nextDraftBatch.id).toBe('batch-2');
    expect(requestMock).toHaveBeenCalledWith(
      'PATCH',
      '/giftAidClaimBatches/batch-1',
      expect.objectContaining({
        status: 'submitted',
        submittedAt: expect.any(String),
      }),
      GiftAidClaimBatchService.name,
    );
  });

  it('blocks submission when the draft batch still has blocking issues', async () => {
    requestMock
      .mockResolvedValueOnce({
        data: {
          giftAidClaimBatch: {
            id: 'batch-1',
            status: 'draft',
            hasBlockingIssues: false,
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          gifts: [
            {
              id: 'gift-1',
              amount: { amountMicros: 12_000_000, currencyCode: 'GBP' },
              giftAidStatus: 'needs_review',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { updateGiftAidClaimBatch: { id: 'batch-1' } },
      })
      .mockResolvedValueOnce({
        data: {
          giftAidClaimBatch: {
            id: 'batch-1',
            status: 'draft',
            hasBlockingIssues: true,
          },
        },
      });

    await expect(service.submitBatch('batch-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
