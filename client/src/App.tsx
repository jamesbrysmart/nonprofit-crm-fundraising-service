import { useState } from 'react';
import { DailyPrioritiesDrawer } from './components/assistant/DailyPrioritiesDrawer';
import { StagingQueue } from './components/gift-staging/StagingQueue';
import { RecurringAgreementList } from './components/RecurringAgreementList';
import { AppealsView } from './components/AppealsView';
import { HouseholdManager } from './components/HouseholdManager';
import { ManualGiftEntryDrawer } from './components/manual-entry/ManualGiftEntryDrawer';
import { ActionDrawer } from './components/operations-shell/ActionDrawer';
import { ReconciliationView } from './components/reconciliation/ReconciliationView';

type ViewMode =
  | 'queue'
  | 'agreements'
  | 'appeals'
  | 'reconciliation';

type ViewConfig = {
  label: string;
};

const VIEW_CONFIG: Record<ViewMode, ViewConfig> = {
  queue: {
    label: 'Gift processing',
  },
  agreements: {
    label: 'Recurring donations',
  },
  appeals: {
    label: 'Appeals',
  },
  reconciliation: {
    label: 'Reconciliation',
  },
};

const PRIMARY_VIEWS: ViewMode[] = ['queue', 'agreements', 'appeals', 'reconciliation'];

const classNames = (...classes: Array<string | false | undefined>): string =>
  classes.filter(Boolean).join(' ');

export function App(): JSX.Element {
  const [view, setView] = useState<ViewMode>('queue');
  const [isManualEntryOpen, setIsManualEntryOpen] = useState(false);
  const [isHouseholdsOpen, setIsHouseholdsOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const activeConfig = VIEW_CONFIG[view];

  const renderMainContent = () => {
    if (view === 'queue') {
      return <StagingQueue />;
    }

    if (view === 'agreements') {
      return <RecurringAgreementList />;
    }

    if (view === 'appeals') {
      return <AppealsView />;
    }

    if (view === 'reconciliation') {
      return <ReconciliationView />;
    }

    return null;
  };

  return (
    <div className="f-flex f-min-h-screen f-bg-canvas f-text-ink f-antialiased lg:f-flex-row f-flex-col">
      <aside
        className="f-w-full lg:f-w-56 f-bg-white/90 f-backdrop-blur f-border-b f-border-slate-200 lg:f-border-b-0 lg:f-border-r f-flex f-flex-col f-gap-5 f-px-4 f-py-4 lg:f-px-4 lg:f-py-5"
        aria-label="Fundraising admin navigation"
      >
        <div className="f-space-y-5">
          <div className="f-flex f-items-center f-gap-3">
            <div className="f-inline-flex f-h-9 f-w-9 f-items-center f-justify-center f-rounded-xl f-border f-border-slate-200 f-bg-slate-50 f-text-sm f-font-semibold f-text-ink">
              FR
            </div>
            <div>
              <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                Workspace
              </p>
              <h1 className="f-m-0 f-text-base f-font-semibold f-text-ink">Fundraising</h1>
            </div>
          </div>

          <div className="f-space-y-2">
            <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
              Workflows
            </p>
            <nav className="f-flex f-flex-col f-gap-1.5" aria-label="Fundraising workspace modes">
              {PRIMARY_VIEWS.map((item) => {
                const detail = VIEW_CONFIG[item];
                const isActive = view === item;

                return (
                  <button
                    key={item}
                    type="button"
                    className={classNames(
                      'f-flex f-items-center f-justify-between f-gap-3 f-rounded-xl f-border f-px-3 f-py-2.5 f-text-left f-text-sm f-font-medium f-transition',
                      isActive
                        ? 'f-border-primary/30 f-bg-primary/10 f-text-primary'
                        : 'f-border-transparent f-bg-transparent f-text-slate-600 hover:f-border-slate-200 hover:f-bg-slate-50 hover:f-text-ink',
                    )}
                    onClick={() => setView(item)}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span>{detail.label}</span>
                    {isActive ? (
                      <span className="f-h-2 f-w-2 f-rounded-full f-bg-primary" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="f-space-y-2 f-border-t f-border-slate-200 f-pt-4">
            <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
              Utilities
            </p>
            <div className="f-flex f-flex-col f-gap-2">
              <button
                type="button"
                className="f-btn--ghost f-justify-start"
                onClick={() => setIsAssistantOpen(true)}
              >
                Ask AI
              </button>
              <button
                type="button"
                className="f-btn--secondary f-justify-start"
                onClick={() => setIsManualEntryOpen(true)}
              >
                Log manual gift
              </button>
            </div>
          </div>
        </div>
      </aside>

      <main className="f-flex f-flex-col f-flex-1 f-bg-canvas">
        <header className="f-border-b f-border-slate-200 f-bg-white/80 f-backdrop-blur">
          <div className="f-flex f-items-center f-justify-between f-gap-3 f-px-5 f-py-3 lg:f-px-8">
            <h2 className="f-m-0 f-text-lg f-font-semibold f-text-ink">{activeConfig.label}</h2>
          </div>
        </header>

        <div className="f-flex-1 f-overflow-y-auto f-px-5 f-py-4 lg:f-px-8 lg:f-py-5">
          {renderMainContent()}
        </div>
      </main>

      <ManualGiftEntryDrawer
        open={isManualEntryOpen}
        onClose={() => {
          setIsManualEntryOpen(false);
        }}
        onOpenHouseholds={() => {
          setIsHouseholdsOpen(true);
        }}
      />
      <DailyPrioritiesDrawer
        open={isAssistantOpen}
        onClose={() => {
          setIsAssistantOpen(false);
        }}
        onSelectView={(nextView) => {
          setView(nextView);
        }}
      />
      <ActionDrawer
        open={isHouseholdsOpen}
        onClose={() => {
          setIsHouseholdsOpen(false);
        }}
        width="wide"
        ariaLabel="Households drawer"
      >
        <div className="drawer-header">
          <div>
            <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
              Supporting records
            </p>
            <h3 className="f-text-xl f-font-semibold f-text-ink f-m-0">Households</h3>
            <p className="small-text f-mt-2 f-mb-0">
              Manage shared mailing details and household membership without leaving the fundraising workspace.
            </p>
          </div>
          <button type="button" className="f-btn--ghost" onClick={() => setIsHouseholdsOpen(false)}>
            Close
          </button>
        </div>

        <div className="f-overflow-y-auto f-pr-1">
          <HouseholdManager />
        </div>
      </ActionDrawer>
    </div>
  );
}
