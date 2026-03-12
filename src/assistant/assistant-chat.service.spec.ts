import { ConfigService } from '@nestjs/config';
import { AssistantChatService } from './assistant-chat.service';
import { AssistantService } from './assistant.service';

describe('AssistantChatService', () => {
  let service: AssistantChatService;
  let configService: jest.Mocked<ConfigService>;
  let assistantService: jest.Mocked<AssistantService>;

  beforeEach(() => {
    configService = {
      get: jest.fn(),
    } as unknown as jest.Mocked<ConfigService>;
    assistantService = {
      getDailyPriorities: jest.fn(),
      getSignalDetail: jest.fn(),
    } as unknown as jest.Mocked<AssistantService>;

    configService.get.mockReturnValue(undefined);

    service = new AssistantChatService(configService, assistantService);
  });

  it('falls back to deterministic daily signals when no OpenAI key is configured', async () => {
    assistantService.getDailyPriorities.mockResolvedValue({
      generatedAt: '2026-03-09T09:00:00.000Z',
      supportedPrompt: 'What are my priorities for today?',
      title: "Today's priorities",
      summary: 'You have a grant deadline today.',
      priorities: [
        {
          id: 'opp-1',
          signal: 'opportunity_deadline_today',
          priority: 'high',
          headline: 'A grant application deadline is today and needs attention.',
          detail: 'At least one active funding opportunity has its close date today.',
          count: 1,
          action: {
            kind: 'external_url',
            label: 'Open grants pipeline',
            url: '/objects/opportunities',
          },
          evidence: [],
        },
      ],
      incompleteSources: [],
    });

    const result = await service.chat({
      messages: [{ role: 'user', content: 'What are my priorities for today?' }],
    });

    expect(result.fallbackUsed).toBe(true);
    expect(result.usedTools).toEqual(['get_daily_signals']);
    expect(result.cards).toHaveLength(1);
    expect(result.message).toContain('grant deadline');
  });

  it('falls back to signal detail when a follow-up question names a signal', async () => {
    assistantService.getSignalDetail.mockResolvedValue({
      generatedAt: '2026-03-09T09:00:00.000Z',
      supportedPrompt: 'What are my priorities for today?',
      signal: {
        id: 'batch-1',
        signal: 'open_gift_batches',
        priority: 'high',
        headline: 'A weekend response batch is waiting for review this morning.',
        detail: 'Open recent batches are still sitting in the queue.',
        count: 1,
        action: {
          kind: 'local_view',
          label: 'Open staging queue',
          view: 'queue',
        },
        evidence: [
          {
            id: 'batch-1',
            label: 'Weekend response batch',
            meta: 'open · Created over the weekend',
          },
        ],
      },
      incompleteSources: [],
    });

    const result = await service.chat({
      messages: [
        { role: 'user', content: 'What are my priorities for today?' },
        { role: 'assistant', content: 'You have a weekend batch waiting.' },
        { role: 'user', content: 'What is in the weekend batch?' },
      ],
    });

    expect(result.fallbackUsed).toBe(true);
    expect(result.usedTools).toEqual(['get_signal_detail']);
    expect(result.cards[0]?.signal).toBe('open_gift_batches');
    expect(result.message).toContain('weekend response batch');
  });
});
