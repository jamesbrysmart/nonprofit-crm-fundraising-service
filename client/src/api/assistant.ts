import { fetchJson } from '../api-shared/http';

export type AssistantPriorityLevel = 'high' | 'medium' | 'low';

export type AssistantAction =
  | {
      kind: 'local_view';
      label: string;
      view: 'queue' | 'agreements' | 'appeals';
    }
  | {
      kind: 'external_url';
      label: string;
      url: string;
    };

export interface AssistantEvidenceItem {
  id: string;
  label: string;
  meta?: string;
}

export interface AssistantPriorityCard {
  id: string;
  signal:
    | 'appeal_recent_launch'
    | 'opportunity_deadline_today'
    | 'open_gift_batches'
    | 'high_value_staging_gifts'
    | 'recurring_supporters_need_attention'
    | 'due_tasks';
  priority: AssistantPriorityLevel;
  headline: string;
  detail: string;
  count: number;
  action: AssistantAction;
  evidence: AssistantEvidenceItem[];
}

export interface DailyPrioritiesResponse {
  generatedAt: string;
  supportedPrompt: string;
  title: string;
  summary: string;
  priorities: AssistantPriorityCard[];
  incompleteSources: string[];
}

export async function fetchDailyPriorities(): Promise<DailyPrioritiesResponse> {
  return fetchJson<DailyPrioritiesResponse>('/api/fundraising/assistant/daily-priorities');
}

export interface AssistantChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantChatResponse {
  message: string;
  cards: AssistantPriorityCard[];
  followUps: string[];
  usedTools: string[];
  incompleteSources: string[];
  supportedPrompt: string;
  fallbackUsed: boolean;
}

export async function sendAssistantChat(
  messages: AssistantChatMessage[],
): Promise<AssistantChatResponse> {
  return fetchJson<AssistantChatResponse>('/api/fundraising/assistant/chat', {
    method: 'POST',
    body: {
      messages,
    },
  });
}
