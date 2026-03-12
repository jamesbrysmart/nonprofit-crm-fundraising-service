import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AssistantService } from './assistant.service';
import {
  AssistantChatMessage,
  AssistantChatRequest,
  AssistantChatResponse,
  AssistantPriorityCard,
  AssistantSignalType,
} from './assistant.types';

type ToolName = 'get_daily_signals' | 'get_signal_detail';

type ChatCompletionMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content?: string | null;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: ToolName;
      arguments: string;
    };
  }>;
  tool_call_id?: string;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: ChatCompletionMessage;
  }>;
};

@Injectable()
export class AssistantChatService {
  private readonly logger = new Logger(AssistantChatService.name);
  private readonly model: string;
  private readonly endpoint = 'https://api.openai.com/v1/chat/completions';

  constructor(
    private readonly configService: ConfigService,
    private readonly assistantService: AssistantService,
  ) {
    this.model =
      this.configService.get<string>('FUNDRAISING_ASSISTANT_MODEL') ??
      'gpt-4o-mini';
  }

  async chat(request: AssistantChatRequest): Promise<AssistantChatResponse> {
    const messages = this.normalizeMessages(request);
    const latestUserMessage = this.getLatestUserMessage(messages);
    if (!latestUserMessage) {
      throw new BadRequestException('At least one user message is required.');
    }

    const openAiApiKey = this.configService.get<string>('OPENAI_API_KEY')?.trim();
    if (!openAiApiKey) {
      return this.buildFallbackResponse(messages, latestUserMessage, true);
    }

    try {
      const baseMessages: ChatCompletionMessage[] = [
        { role: 'system', content: this.buildSystemPrompt() },
        ...messages.map((message) => ({
          role: message.role,
          content: message.content,
        })),
      ];

      const initialResponse = await this.callOpenAi({
        apiKey: openAiApiKey,
        messages: baseMessages,
        tools: this.buildToolDefinitions(),
      });

      const toolCall = initialResponse.choices?.[0]?.message?.tool_calls?.[0];
      if (!toolCall) {
        return this.buildFallbackResponse(messages, latestUserMessage, true);
      }

      const toolResult = await this.executeToolCall(toolCall.function.name, toolCall.function.arguments);

      const finalResponse = await this.callOpenAi({
        apiKey: openAiApiKey,
        messages: [
          ...baseMessages,
          {
            role: 'assistant',
            content: initialResponse.choices?.[0]?.message?.content ?? null,
            tool_calls: [toolCall],
          },
          {
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify(toolResult.payload),
          },
        ],
      });

      const finalMessage = finalResponse.choices?.[0]?.message?.content?.trim();
      if (!finalMessage) {
        return this.buildFallbackResponse(messages, latestUserMessage, true);
      }

      return {
        message: this.sanitizeAssistantMessage(finalMessage),
        cards: toolResult.cards,
        followUps: this.buildFollowUps(toolResult.toolName, toolResult.cards),
        usedTools: [toolResult.toolName],
        incompleteSources: toolResult.incompleteSources,
        supportedPrompt: toolResult.supportedPrompt,
        fallbackUsed: false,
      };
    } catch (error) {
      this.logger.warn(
        `Assistant chat fell back to deterministic mode: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return this.buildFallbackResponse(messages, latestUserMessage, true);
    }
  }

  private normalizeMessages(request: AssistantChatRequest): AssistantChatMessage[] {
    if (!request || !Array.isArray(request.messages)) {
      throw new BadRequestException('messages must be an array');
    }

    return request.messages
      .map((message) => {
        if (!message || typeof message !== 'object') {
          return null;
        }

        const role =
          message.role === 'assistant' || message.role === 'user'
            ? message.role
            : null;
        const content =
          typeof message.content === 'string' ? message.content.trim() : '';

        if (!role || content.length === 0) {
          return null;
        }

        return {
          role,
          content,
        } satisfies AssistantChatMessage;
      })
      .filter((message): message is AssistantChatMessage => Boolean(message))
      .slice(-8);
  }

  private getLatestUserMessage(messages: AssistantChatMessage[]): string | null {
    const latest = [...messages].reverse().find((message) => message.role === 'user');
    return latest?.content ?? null;
  }

  private buildSystemPrompt(): string {
    return [
      'You are a fundraising copilot inside a modern CRM.',
      'Always use one of the provided tools before answering.',
      'Do not invent data or counts.',
      'Base your answer only on the tool output.',
      'Keep answers concise, professional, and action-oriented.',
      'Write plain prose only in 2 to 4 sentences.',
      'Do not use markdown, bullets, numbering, bold text, headings, or links.',
      'Do not use labels such as Priority, Action, Count, or Action Link.',
      'Do not restate every card mechanically.',
      'Summarize the most important implications and what needs attention first.',
      'The detailed cards and actions are shown elsewhere in the UI, so do not describe them.',
      'If the user asks a follow-up about a specific priority, use get_signal_detail.',
      'If the user asks for a morning briefing or priorities, use get_daily_signals.',
    ].join(' ');
  }

  private buildToolDefinitions(): Array<Record<string, unknown>> {
    return [
      {
        type: 'function',
        function: {
          name: 'get_daily_signals',
          description:
            'Fetch today’s cross-CRM fundraising signals across grants, appeals, gift batches, gifts, recurring support, and tasks.',
          parameters: {
            type: 'object',
            properties: {},
            additionalProperties: false,
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'get_signal_detail',
          description:
            'Fetch detailed evidence for a specific fundraising signal surfaced in the morning briefing.',
          parameters: {
            type: 'object',
            properties: {
              signal: {
                type: 'string',
                enum: [
                  'appeal_recent_launch',
                  'opportunity_deadline_today',
                  'open_gift_batches',
                  'high_value_staging_gifts',
                  'recurring_supporters_needing_attention',
                  'due_tasks',
                ],
              },
            },
            required: ['signal'],
            additionalProperties: false,
          },
        },
      },
    ];
  }

  private async executeToolCall(name: ToolName, argumentsJson: string): Promise<{
    toolName: ToolName;
    payload: unknown;
    cards: AssistantPriorityCard[];
    incompleteSources: string[];
    supportedPrompt: string;
  }> {
    if (name === 'get_daily_signals') {
      const result = await this.assistantService.getDailySignals();
      return {
        toolName: name,
        payload: result,
        cards: result.signals,
        incompleteSources: result.incompleteSources,
        supportedPrompt: result.supportedPrompt,
      };
    }

    const parsedArguments = this.parseSignalArguments(argumentsJson);
    const result = await this.assistantService.getSignalDetail(parsedArguments.signal);
    return {
      toolName: name,
      payload: result,
      cards: result.signal ? [result.signal] : [],
      incompleteSources: result.incompleteSources,
      supportedPrompt: result.supportedPrompt,
    };
  }

  private parseSignalArguments(argumentsJson: string): { signal: AssistantSignalType } {
    try {
      const parsed = JSON.parse(argumentsJson) as { signal?: AssistantSignalType };
      if (!parsed.signal) {
        throw new Error('signal is required');
      }
      return {
        signal: parsed.signal,
      };
    } catch (error) {
      throw new BadRequestException(
        `Invalid signal detail arguments: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async callOpenAi(input: {
    apiKey: string;
    messages: ChatCompletionMessage[];
    tools?: Array<Record<string, unknown>>;
  }): Promise<ChatCompletionResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${input.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.2,
          messages: input.messages,
          tools: input.tools,
          tool_choice: input.tools ? 'auto' : undefined,
        }),
        signal: controller.signal,
      });

      const rawBody = await response.text();
      if (!response.ok) {
        throw new ServiceUnavailableException(
          rawBody || 'OpenAI assistant request failed',
        );
      }

      return rawBody ? (JSON.parse(rawBody) as ChatCompletionResponse) : {};
    } finally {
      clearTimeout(timeout);
    }
  }

  private async buildFallbackResponse(
    messages: AssistantChatMessage[],
    latestUserMessage: string,
    fallbackUsed: boolean,
  ): Promise<AssistantChatResponse> {
    const toolIntent = this.inferFallbackTool(latestUserMessage, messages);

    if (toolIntent === 'get_signal_detail') {
      const signal = this.inferSignalFromMessage(latestUserMessage);
      if (signal) {
        const result = await this.assistantService.getSignalDetail(signal);
        if (result.signal) {
          return {
            message: this.sanitizeAssistantMessage(
              this.buildSignalDetailReply(result.signal),
            ),
            cards: [result.signal],
            followUps: ['What are my priorities for today?'],
            usedTools: ['get_signal_detail'],
            incompleteSources: result.incompleteSources,
            supportedPrompt: result.supportedPrompt,
            fallbackUsed,
          };
        }
      }
    }

    const result = await this.assistantService.getDailyPriorities();

    return {
      message: this.sanitizeAssistantMessage(result.summary),
      cards: result.priorities,
      followUps: this.buildFollowUps('get_daily_signals', result.priorities),
      usedTools: ['get_daily_signals'],
      incompleteSources: result.incompleteSources,
      supportedPrompt: result.supportedPrompt,
      fallbackUsed,
    };
  }

  private inferFallbackTool(
    latestUserMessage: string,
    messages: AssistantChatMessage[],
  ): ToolName {
    const normalized = latestUserMessage.toLowerCase();
    const hasPriorAssistantTurn = messages.some((message) => message.role === 'assistant');
    if (
      hasPriorAssistantTurn &&
      (normalized.includes('why') ||
        normalized.includes('which') ||
        normalized.includes('show') ||
        normalized.includes('grant') ||
        normalized.includes('batch') ||
        normalized.includes('appeal') ||
        normalized.includes('recurring') ||
        normalized.includes('task'))
    ) {
      return 'get_signal_detail';
    }

    return 'get_daily_signals';
  }

  private inferSignalFromMessage(
    message: string,
  ): AssistantSignalType | null {
    const normalized = message.toLowerCase();
    if (normalized.includes('grant') || normalized.includes('deadline') || normalized.includes('opportunit')) {
      return 'opportunity_deadline_today';
    }
    if (normalized.includes('appeal') || normalized.includes('campaign')) {
      return 'appeal_recent_launch';
    }
    if (normalized.includes('batch')) {
      return 'open_gift_batches';
    }
    if (normalized.includes('high-value') || normalized.includes('high value') || normalized.includes('gift')) {
      return 'high_value_staging_gifts';
    }
    if (normalized.includes('recurring')) {
      return 'recurring_supporters_needing_attention';
    }
    if (normalized.includes('task')) {
      return 'due_tasks';
    }

    return null;
  }

  private buildSignalDetailReply(signal: AssistantPriorityCard): string {
    const evidence = signal.evidence
      .slice(0, 2)
      .map((item) => (item.meta ? `${item.label} (${item.meta})` : item.label))
      .join('; ');

    return evidence.length > 0
      ? `${signal.headline} ${signal.detail} The strongest evidence right now is ${evidence}.`
      : `${signal.headline} ${signal.detail}`;
  }

  private sanitizeAssistantMessage(message: string): string {
    const withoutLinks = message.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    const withoutMarkdown = withoutLinks
      .replace(/\*\*/g, '')
      .replace(/^[-*]\s+/gm, '')
      .replace(/^\d+\.\s+/gm, '');
    const flattenedWhitespace = withoutMarkdown
      .split(/\r?\n+/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .join(' ');

    return flattenedWhitespace.replace(/\s{2,}/g, ' ').trim();
  }

  private buildFollowUps(
    toolName: ToolName,
    cards: AssistantPriorityCard[],
  ): string[] {
    if (toolName === 'get_daily_signals') {
      const suggestions = cards
        .slice(0, 3)
        .map((card) => this.followUpForSignal(card.signal));
      return Array.from(new Set(suggestions)).filter((entry): entry is string => Boolean(entry));
    }

    return ['What are my priorities for today?'];
  }

  private followUpForSignal(signal: AssistantSignalType): string | null {
    switch (signal) {
      case 'opportunity_deadline_today':
        return 'Why is the grant deadline urgent?';
      case 'open_gift_batches':
        return 'What is in the weekend batch?';
      case 'appeal_recent_launch':
        return 'What donor activity came in after the appeal launch?';
      case 'high_value_staging_gifts':
        return 'Which high-value gifts need follow-up?';
      case 'recurring_supporters_needing_attention':
        return 'Which recurring supporters need attention?';
      case 'due_tasks':
        return 'Which tasks are overdue?';
      default:
        return null;
    }
  }
}
