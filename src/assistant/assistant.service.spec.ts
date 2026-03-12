import { AssistantService } from './assistant.service';
import { AppealService } from '../appeal/appeal.service';
import { GiftBatchService } from '../gift-batch/gift-batch.service';
import { GiftStagingService } from '../gift-staging/gift-staging.service';
import { OpportunityService } from '../opportunity/opportunity.service';
import { RecurringAgreementService } from '../recurring-agreement/recurring-agreement.service';
import { TaskService } from '../task/task.service';

describe('AssistantService', () => {
  let service: AssistantService;
  let appealService: jest.Mocked<AppealService>;
  let giftBatchService: jest.Mocked<GiftBatchService>;
  let giftStagingService: jest.Mocked<GiftStagingService>;
  let opportunityService: jest.Mocked<OpportunityService>;
  let recurringAgreementService: jest.Mocked<RecurringAgreementService>;
  let taskService: jest.Mocked<TaskService>;

  beforeEach(() => {
    appealService = {
      listAppeals: jest.fn(),
    } as unknown as jest.Mocked<AppealService>;
    giftBatchService = {
      listGiftBatches: jest.fn(),
    } as unknown as jest.Mocked<GiftBatchService>;
    giftStagingService = {
      listGiftStaging: jest.fn(),
    } as unknown as jest.Mocked<GiftStagingService>;
    opportunityService = {
      searchOpportunities: jest.fn(),
    } as unknown as jest.Mocked<OpportunityService>;
    recurringAgreementService = {
      listAgreements: jest.fn(),
    } as unknown as jest.Mocked<RecurringAgreementService>;
    taskService = {
      listTasks: jest.fn(),
    } as unknown as jest.Mocked<TaskService>;

    service = new AssistantService(
      appealService,
      giftBatchService,
      giftStagingService,
      opportunityService,
      recurringAgreementService,
      taskService,
    );
  });

  it('builds a prioritised morning briefing from live signals', async () => {
    appealService.listAppeals.mockResolvedValue({
      data: {
        appeals: [
          {
            id: 'app-1',
            name: 'End Sewage Pollution',
            startDate: '2026-03-07',
            giftCount: 4,
            donorCount: 3,
          },
        ],
      },
    });
    giftBatchService.listGiftBatches.mockResolvedValue({
      data: {
        giftBatches: [
          {
            id: 'batch-1',
            name: 'Weekend response batch',
            status: 'open',
            createdAt: '2026-03-08T09:00:00.000Z',
            totalCount: 12,
          },
        ],
      },
    });
    opportunityService.searchOpportunities.mockResolvedValue({
      data: {
        opportunities: [
          {
            id: 'opp-1',
            name: 'Environment Agency Grant',
            stage: 'PROPOSAL',
            closeDate: '2026-03-09',
            opportunityType: 'Grant',
            companyName: 'Environment Agency',
          },
        ],
      },
    });
    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [
        {
          id: 'stg-1',
          donorFirstName: 'Ava',
          donorLastName: 'Carey',
          amountMicros: 1_500_000_000,
          currencyCode: 'GBP',
          giftDate: '2026-03-08',
          updatedAt: '2026-03-08T13:00:00.000Z',
          processingStatus: 'pending',
          autoProcess: false,
          giftAidEligible: false,
          rawPayloadAvailable: true,
        },
      ],
      meta: { hasMore: false },
    });
    recurringAgreementService.listAgreements.mockResolvedValue({
      data: {
        recurringAgreements: [
          {
            id: 'ra-1',
            status: 'delinquent',
            nextExpectedAt: '2026-03-08T00:00:00.000Z',
          },
        ],
      },
    });
    taskService.listTasks.mockResolvedValue({
      data: {
        tasks: [
          {
            id: 'task-1',
            title: 'Call major donor',
            dueAt: '2026-03-08T10:00:00.000Z',
            status: 'TODO',
          },
        ],
      },
    });

    const result = await service.getDailyPriorities(new Date('2026-03-09T09:00:00.000Z'));

    expect(result.supportedPrompt).toBe('What are my priorities for today?');
    expect(result.priorities).toHaveLength(6);
    expect(result.priorities[0]).toMatchObject({
      signal: 'appeal_recent_launch',
      action: {
        kind: 'local_view',
        view: 'appeals',
      },
    });
    expect(result.priorities[1]).toMatchObject({
      signal: 'opportunity_deadline_today',
      action: {
        kind: 'external_url',
        url: '/objects/opportunities',
      },
    });
    expect(result.priorities[2]).toMatchObject({
      signal: 'open_gift_batches',
    });
    expect(result.priorities[3]).toMatchObject({
      signal: 'high_value_staging_gifts',
    });
    expect(result.priorities[4]).toMatchObject({
      signal: 'recurring_supporters_needing_attention',
    });
    expect(result.priorities[5]).toMatchObject({
      signal: 'due_tasks',
      action: {
        kind: 'external_url',
        url: '/tasks',
      },
    });
    expect(result.summary).toContain('End Sewage Pollution launched recently');
    expect(result.incompleteSources).toEqual([]);
  });

  it('degrades cleanly when one source fails', async () => {
    appealService.listAppeals.mockRejectedValue(new Error('boom'));
    opportunityService.searchOpportunities.mockResolvedValue({
      data: {
        opportunities: [],
      },
    });
    giftBatchService.listGiftBatches.mockResolvedValue({
      data: {
        giftBatches: [],
      },
    });
    giftStagingService.listGiftStaging.mockResolvedValue({
      data: [],
      meta: { hasMore: false },
    });
    recurringAgreementService.listAgreements.mockResolvedValue({
      data: {
        recurringAgreements: [],
      },
    });
    taskService.listTasks.mockResolvedValue({
      data: {
        tasks: [],
      },
    });

    const result = await service.getDailyPriorities(new Date('2026-03-09T09:00:00.000Z'));

    expect(result.priorities).toEqual([]);
    expect(result.incompleteSources).toEqual(['appeals']);
    expect(result.summary).toContain('queue looks clear');
  });
});
