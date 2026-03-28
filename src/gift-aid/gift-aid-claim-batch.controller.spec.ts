import { GiftAidClaimBatchController } from './gift-aid-claim-batch.controller';
import { GiftAidClaimBatchService } from './gift-aid-claim-batch.service';

describe('GiftAidClaimBatchController', () => {
  let controller: GiftAidClaimBatchController;
  let giftAidClaimBatchService: jest.Mocked<GiftAidClaimBatchService>;

  beforeEach(() => {
    giftAidClaimBatchService = {
      getCurrentDraftBatch: jest.fn(),
      submitBatch: jest.fn(),
    } as unknown as jest.Mocked<GiftAidClaimBatchService>;

    controller = new GiftAidClaimBatchController(giftAidClaimBatchService);
  });

  it('returns the current draft batch in the expected envelope', async () => {
    giftAidClaimBatchService.getCurrentDraftBatch.mockResolvedValue({
      id: 'batch-1',
      status: 'draft',
      giftCount: 2,
      hasBlockingIssues: false,
      blockingIssueCount: 0,
      totalAmount: {
        amountMicros: 45_000_000,
        currencyCode: 'GBP',
      },
    } as never);

    await expect(controller.getCurrentDraft()).resolves.toEqual({
      data: {
        giftAidClaimBatch: {
          id: 'batch-1',
          status: 'draft',
          giftCount: 2,
          hasBlockingIssues: false,
          blockingIssueCount: 0,
          totalAmount: {
            amountMicros: 45_000_000,
            currencyCode: 'GBP',
          },
        },
      },
    });
  });

  it('returns null when no current draft exists', async () => {
    giftAidClaimBatchService.getCurrentDraftBatch.mockResolvedValue(undefined);

    await expect(controller.getCurrentDraft()).resolves.toEqual({
      data: {
        giftAidClaimBatch: null,
      },
    });
  });

  it('delegates submission and returns the expected envelope', async () => {
    giftAidClaimBatchService.submitBatch.mockResolvedValue({
      submittedBatch: {
        id: 'batch-1',
        status: 'submitted',
        submittedAt: '2026-03-26T12:00:00.000Z',
      },
      nextDraftBatch: {
        id: 'batch-2',
        status: 'draft',
      },
    } as never);

    await expect(controller.submitBatch('batch-1')).resolves.toEqual({
      data: {
        submittedBatch: {
          id: 'batch-1',
          status: 'submitted',
          submittedAt: '2026-03-26T12:00:00.000Z',
        },
        nextDraftBatch: {
          id: 'batch-2',
          status: 'draft',
        },
      },
    });

    expect(giftAidClaimBatchService.submitBatch).toHaveBeenCalledWith('batch-1');
  });
});
