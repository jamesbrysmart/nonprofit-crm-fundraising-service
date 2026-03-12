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
  signal: AssistantSignalType;
  priority: AssistantPriorityLevel;
  headline: string;
  detail: string;
  count: number;
  action: AssistantAction;
  evidence: AssistantEvidenceItem[];
}

export type AssistantSignalType =
  | 'appeal_recent_launch'
  | 'opportunity_deadline_today'
  | 'open_gift_batches'
  | 'high_value_staging_gifts'
  | 'recurring_supporters_needing_attention'
  | 'due_tasks';

export interface DailyPrioritiesResponse {
  generatedAt: string;
  supportedPrompt: string;
  title: string;
  summary: string;
  priorities: AssistantPriorityCard[];
  incompleteSources: string[];
}

export interface AssistantSignalsResponse {
  generatedAt: string;
  supportedPrompt: string;
  signals: AssistantPriorityCard[];
  incompleteSources: string[];
}

export interface AssistantSignalDetailResponse {
  generatedAt: string;
  supportedPrompt: string;
  signal: AssistantPriorityCard | null;
  incompleteSources: string[];
}

export interface AssistantChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantChatRequest {
  messages: AssistantChatMessage[];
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
