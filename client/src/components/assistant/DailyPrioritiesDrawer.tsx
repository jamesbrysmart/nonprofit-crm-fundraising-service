import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  sendAssistantChat,
  type AssistantChatMessage,
  type AssistantChatResponse,
  type AssistantPriorityCard,
} from '../../api/assistant';
import { ActionDrawer } from '../operations-shell/ActionDrawer';
import { DrawerSection } from '../ui/DrawerSection';
import { ErrorState } from '../ui/ErrorState';

type AssistantView = 'queue' | 'agreements' | 'appeals';

interface DailyPrioritiesDrawerProps {
  open: boolean;
  onClose(): void;
  onSelectView(view: AssistantView): void;
}

type AssistantTurn = {
  role: 'user' | 'assistant';
  content: string;
  cards?: AssistantPriorityCard[];
  followUps?: string[];
  usedTools?: string[];
  incompleteSources?: string[];
  fallbackUsed?: boolean;
};

export function DailyPrioritiesDrawer({
  open,
  onClose,
  onSelectView,
}: DailyPrioritiesDrawerProps): JSX.Element | null {
  const [prompt, setPrompt] = useState('What are my priorities for today?');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thread, setThread] = useState<AssistantTurn[]>([]);

  const sendPrompt = async (promptValue: string) => {
    const trimmedPrompt = promptValue.trim();
    if (trimmedPrompt.length === 0) {
      return;
    }

    const userTurn: AssistantTurn = {
      role: 'user',
      content: trimmedPrompt,
    };
    const nextThread = [...thread, userTurn];

    setThread(nextThread);
    setLoading(true);
    setError(null);

    try {
      const next = await sendAssistantChat(toChatMessages(nextThread));
      setThread([
        ...nextThread,
        mapAssistantResponseToTurn(next),
      ]);
      setPrompt(next.supportedPrompt);
    } catch (nextError) {
      setThread(nextThread);
      setError(
        nextError instanceof Error
          ? nextError.message
          : 'Failed to load today’s priorities.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await sendPrompt(prompt);
  };

  const handleAction = (action: AssistantPriorityCard['action']) => {
    if (action.kind === 'local_view') {
      onSelectView(action.view);
      onClose();
      return;
    }

    window.location.assign(action.url);
  };

  const latestAssistantTurn = [...thread]
    .reverse()
    .find((turn) => turn.role === 'assistant');

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      width="default"
      ariaLabel="Fundraising copilot"
    >
      <header className="drawer-header">
        <div>
          <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
            Fundraising copilot
          </p>
          <h3 className="f-text-xl f-font-semibold f-text-ink f-m-0">Morning briefing</h3>
          <p className="small-text f-mt-2 f-mb-0">
            Review today’s priorities and ask follow-up questions without leaving the workspace.
          </p>
        </div>
        <button type="button" className="f-btn--ghost" onClick={onClose}>
          Close
        </button>
      </header>

      <div className="assistant-drawer-body">
        <div className="assistant-thread">
          {thread.map((turn, index) =>
            turn.role === 'user' ? (
              <div key={`user-${index}`} className="assistant-message assistant-message--user">
                <p className="assistant-message__label">Prompt</p>
                <p className="assistant-message__body">{turn.content}</p>
              </div>
            ) : (
              <div key={`assistant-${index}`} className="assistant-message assistant-message--assistant">
                <p className="assistant-message__label">Copilot</p>
                <div className="assistant-message__stack">
                  <div className="assistant-message__summary">
                    <p className="assistant-message__summary-label">Copilot summary</p>
                    <p className="assistant-message__body">{turn.content}</p>
                    {turn.usedTools?.includes('get_daily_signals') ? (
                      <p className="assistant-message__meta">
                        Reviewed across grants, appeals, gifts, recurring income, and tasks.
                      </p>
                    ) : null}
                    {turn.incompleteSources && turn.incompleteSources.length > 0 ? (
                      <p className="assistant-message__meta">
                        Some sources were unavailable: {turn.incompleteSources.join(', ')}.
                      </p>
                    ) : null}
                  </div>

                  {turn.cards && turn.cards.length > 0 ? (
                    <div className="assistant-priority-list">
                      {turn.cards.map((priority) => (
                        <DrawerSection
                          key={priority.id}
                          className="assistant-priority-card"
                          title={
                            <div className="assistant-priority-card__title">
                              <span
                                className={`assistant-priority-card__dot assistant-priority-card__dot--${priority.priority}`}
                                aria-hidden="true"
                              />
                              <h4>{priority.headline}</h4>
                            </div>
                          }
                          action={
                            <button
                              type="button"
                              className="f-btn--secondary"
                              onClick={() => handleAction(priority.action)}
                            >
                              {priority.action.label}
                            </button>
                          }
                        >
                          <p className="assistant-priority-card__detail">{priority.detail}</p>
                          <p className="assistant-priority-card__count">
                            {priority.count} item{priority.count === 1 ? '' : 's'}
                          </p>
                          {priority.evidence.length > 0 ? (
                            <ul className="assistant-priority-card__evidence">
                              {priority.evidence.map((item) => (
                                <li key={item.id}>
                                  <span className="assistant-priority-card__evidence-label">
                                    {item.label}
                                  </span>
                                  {item.meta ? (
                                    <span className="assistant-priority-card__evidence-meta">
                                      {item.meta}
                                    </span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </DrawerSection>
                      ))}
                    </div>
                  ) : null}

                  {turn.followUps && turn.followUps.length > 0 ? (
                    <div className="assistant-followups">
                      {turn.followUps.map((followUp) => (
                        <button
                          key={followUp}
                          type="button"
                          className="assistant-followups__chip"
                          onClick={() => {
                            void sendPrompt(followUp);
                          }}
                          disabled={loading}
                        >
                          {followUp}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ),
          )}

          {loading ? (
            <div className="assistant-message assistant-message--assistant">
              <p className="assistant-message__label">Copilot</p>
              <p className="assistant-message__body">Pulling together today’s fundraising priorities…</p>
            </div>
          ) : null}

          {!loading && error ? (
            <div className="assistant-message assistant-message--assistant">
              <p className="assistant-message__label">Copilot</p>
              <ErrorState message={error} />
            </div>
          ) : null}
          {!loading && !error && latestAssistantTurn == null ? (
            <div className="assistant-empty-state">
              <p className="assistant-empty-state__title">Start with a morning briefing</p>
              <p className="assistant-empty-state__body">
                Ask the copilot to review today’s fundraising priorities, then use the follow-up prompts to explore the most urgent items.
              </p>
            </div>
          ) : null}
        </div>

        <form className="assistant-composer" onSubmit={handleSubmit}>
          <label htmlFor="assistantPrompt" className="sr-only">
            Ask the copilot
          </label>
          <textarea
            id="assistantPrompt"
            className="assistant-composer__input"
            rows={2}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Ask a follow-up"
          />
          <div className="assistant-composer__actions">
            <div className="assistant-composer__suggestions" aria-label="Suggested prompt">
              <button
                type="button"
                className="assistant-followups__chip"
                disabled={loading}
                onClick={() => setPrompt('What are my priorities for today?')}
              >
                What are my priorities for today?
              </button>
            </div>
            <button type="submit" className="f-btn--primary" disabled={loading}>
              {loading ? 'Thinking…' : 'Send'}
            </button>
          </div>
        </form>
      </div>
    </ActionDrawer>
  );
}

function toChatMessages(turns: AssistantTurn[]): AssistantChatMessage[] {
  return turns.map((turn) => ({
    role: turn.role,
    content: turn.content,
  }));
}

function mapAssistantResponseToTurn(response: AssistantChatResponse): AssistantTurn {
  return {
    role: 'assistant',
    content: response.message,
    cards: response.cards,
    followUps: response.followUps,
    usedTools: response.usedTools,
    incompleteSources: response.incompleteSources,
    fallbackUsed: response.fallbackUsed,
  };
}
