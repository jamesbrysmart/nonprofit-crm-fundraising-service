import type { Meta, StoryObj } from '@storybook/react';
import { useMemo, useState } from 'react';
import { RecordWorkspaceControls } from '../components/operations-shell/RecordWorkspaceControls';
import { RecordWorkspaceHeader } from '../components/operations-shell/RecordWorkspaceHeader';
import { SummaryBand } from '../components/operations-shell/SummaryBand';
import { FilterChipGroup } from '../components/ui/FilterChipGroup';
import { InlineAlert } from '../components/ui/InlineAlert';
import { MetricCard } from '../components/ui/MetricCard';
import { SearchBar } from '../components/ui/SearchBar';

type ScopeMode = 'workspace' | 'parent';

type SummaryBandStoryArgs = {
  scopeMode: ScopeMode;
  totalRecords: number;
  needsAttention: number;
  readyToProcess: number;
  failed: number;
  showScopeAlert: boolean;
  showBulkActions: boolean;
  showQueueFilters: boolean;
};

const meta: Meta<SummaryBandStoryArgs> = {
  title: 'Patterns/Record Browser Shell/Summary and Scope',
  parameters: {
    layout: 'padded',
  },
  args: {
    scopeMode: 'workspace',
    totalRecords: 284,
    needsAttention: 29,
    readyToProcess: 52,
    failed: 5,
    showScopeAlert: true,
    showBulkActions: true,
    showQueueFilters: true,
  },
  argTypes: {
    scopeMode: {
      control: 'inline-radio',
      options: ['workspace', 'parent'],
    },
    totalRecords: { control: { type: 'number', min: 0, step: 1 } },
    needsAttention: { control: { type: 'number', min: 0, step: 1 } },
    readyToProcess: { control: { type: 'number', min: 0, step: 1 } },
    failed: { control: { type: 'number', min: 0, step: 1 } },
    showScopeAlert: { control: 'boolean' },
    showBulkActions: { control: 'boolean' },
    showQueueFilters: { control: 'boolean' },
  },
};

export default meta;

type Story = StoryObj<SummaryBandStoryArgs>;

function clampCount(value: number): number {
  return Math.max(0, Math.floor(value));
}

function SummaryBandPlayground(args: SummaryBandStoryArgs): JSX.Element {
  const [activeQueueFilter, setActiveQueueFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const totalRecords = clampCount(args.totalRecords);
  const needsAttention = clampCount(args.needsAttention);
  const readyToProcess = clampCount(args.readyToProcess);
  const failed = clampCount(args.failed);

  const queueFilterCounts = useMemo(() => {
    const actionable = Math.min(totalRecords, readyToProcess + Math.max(0, needsAttention - failed));
    const blocked = Math.min(totalRecords, needsAttention + failed);
    return {
      actionable,
      blocked,
    };
  }, [totalRecords, needsAttention, readyToProcess, failed]);

  const scopeLabel = args.scopeMode === 'parent' ? 'Parent scope' : 'Workspace scope';
  const scopeTitle =
    args.scopeMode === 'parent' ? 'Gift batch: Autumn Gala 2026' : 'Gift staging queue';

  return (
    <div className="f-max-w-7xl">
      <SummaryBand>
        <div className="f-space-y-4">
          {args.showScopeAlert && args.scopeMode === 'parent' ? (
            <InlineAlert
              tone="info"
              role="status"
              message={`Scoped to parent record: Autumn Gala 2026 (${totalRecords} records).`}
            />
          ) : null}

          <RecordWorkspaceHeader
            scopeLabel={scopeLabel}
            title={scopeTitle}
            description="Prioritize records that can move forward now, then resolve blockers."
            actions={
              <>
                {args.scopeMode === 'parent' ? (
                  <button type="button" className="f-btn--ghost">
                    Back to workspace
                  </button>
                ) : (
                  <button type="button" className="f-btn--secondary">
                    Open parent record
                  </button>
                )}
                {args.showBulkActions && args.scopeMode === 'parent' ? (
                  <button type="button" className="f-btn--secondary">
                    Bulk mark ready
                  </button>
                ) : null}
                <button type="button" className="f-btn--primary">
                  {args.scopeMode === 'parent' ? 'Process batch' : 'Add manual gift'}
                </button>
              </>
            }
            className="sm:f-flex-row sm:f-items-start sm:f-justify-between"
          />

          <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
            <MetricCard label="In scope" value={totalRecords} hint="Current working set" />
            <MetricCard
              label="Needs attention"
              value={needsAttention}
              tone={needsAttention > 0 ? 'warning' : 'default'}
              hint="Require review before processing"
            />
            <MetricCard
              label="Ready now"
              value={readyToProcess}
              tone={readyToProcess > 0 ? 'success' : 'default'}
              hint="Eligible for immediate action"
            />
            {failed > 0 ? (
              <MetricCard
                label="Failed"
                value={failed}
                tone="danger"
                hint="Retry or investigate"
              />
            ) : (
              <MetricCard
                label="Flow health"
                value="Clear"
                tone="success"
                hint="No failed records in scope"
              />
            )}
          </div>

          {args.showQueueFilters ? (
            <div className="f-space-y-2">
              <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                Queue controls
              </p>
              <RecordWorkspaceControls
                className="lg:f-grid-cols-[minmax(0,1.4fr)_minmax(220px,0.8fr)_minmax(220px,0.8fr)] f-gap-3"
                filters={
                  <div className="f-space-y-2">
                    <FilterChipGroup
                      items={[
                        {
                          id: 'all',
                          label: 'All records',
                          count: totalRecords,
                          active: activeQueueFilter === 'all',
                          onClick: () => setActiveQueueFilter('all'),
                        },
                        {
                          id: 'actionable',
                          label: 'Actionable',
                          count: queueFilterCounts.actionable,
                          active: activeQueueFilter === 'actionable',
                          onClick: () => setActiveQueueFilter('actionable'),
                        },
                        {
                          id: 'blocked',
                          label: 'Blocked',
                          count: queueFilterCounts.blocked,
                          active: activeQueueFilter === 'blocked',
                          onClick: () => setActiveQueueFilter('blocked'),
                        },
                        {
                          id: 'recent',
                          label: 'Recently updated',
                          count: Math.min(totalRecords, 16),
                          active: activeQueueFilter === 'recent',
                          onClick: () => setActiveQueueFilter('recent'),
                        },
                      ]}
                    />
                    <div className="f-flex f-gap-2 f-flex-wrap">
                      <button type="button" className="f-btn--ghost">
                        Sort: Updated newest
                      </button>
                      <button type="button" className="f-btn--ghost">
                        More filters
                      </button>
                    </div>
                  </div>
                }
                search={
                  <SearchBar
                    label={args.scopeMode === 'parent' ? 'Search in parent scope' : 'Search workspace'}
                    placeholder="Search by donor, record ID, or source"
                    value={search}
                    onChange={setSearch}
                  />
                }
              />
            </div>
          ) : null}
        </div>
      </SummaryBand>
    </div>
  );
}

export const Playground: Story = {
  render: (args) => <SummaryBandPlayground {...args} />,
};

export const WorkspacePreset: Story = {
  args: {
    scopeMode: 'workspace',
    totalRecords: 284,
    needsAttention: 29,
    readyToProcess: 52,
    failed: 5,
    showScopeAlert: false,
    showBulkActions: false,
    showQueueFilters: true,
  },
  render: (args) => <SummaryBandPlayground {...args} />,
};

export const ParentPreset: Story = {
  args: {
    scopeMode: 'parent',
    totalRecords: 42,
    needsAttention: 11,
    readyToProcess: 24,
    failed: 2,
    showScopeAlert: true,
    showBulkActions: true,
    showQueueFilters: true,
  },
  render: (args) => <SummaryBandPlayground {...args} />,
};
