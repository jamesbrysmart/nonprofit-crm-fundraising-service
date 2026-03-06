import type { Meta, StoryObj } from '@storybook/react';
import { useMemo, useState } from 'react';
import { ActionDrawer } from '../components/operations-shell/ActionDrawer';
import { FeedbackLane } from '../components/operations-shell/FeedbackLane';
import { QueuePanel } from '../components/operations-shell/QueuePanel';
import { SummaryBand } from '../components/operations-shell/SummaryBand';
import { ActionFooter } from '../components/ui/ActionFooter';
import { DataQueueTable } from '../components/ui/DataQueueTable';
import { DrawerSection } from '../components/ui/DrawerSection';
import { FilterChipGroup } from '../components/ui/FilterChipGroup';
import { InlineAlert } from '../components/ui/InlineAlert';
import { MetricCard } from '../components/ui/MetricCard';
import { RowActionCell } from '../components/ui/RowActionCell';
import { SearchBar } from '../components/ui/SearchBar';
import { operationsVisual } from '../components/ui/operationsVisual';
import { statusToneClass } from '../components/gift-staging/queueStatusTone';

type ScopeMode = 'workspace' | 'parent';
type ProcessOutcome = 'none' | 'success' | 'error';

type GiftProcessingArgs = {
  scopeMode: ScopeMode;
  rowVolume: number;
  needsAttention: number;
  readyToProcess: number;
  failed: number;
  loading: boolean;
  showError: boolean;
  filteredEmpty: boolean;
  refreshing: boolean;
  showDrawer: boolean;
  showBatchRunStatus: boolean;
  processOutcome: ProcessOutcome;
};

type QueueRow = {
  id: string;
  donor: string;
  amount: string;
  statusLabel: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
  blocker?: string;
};

const meta: Meta<GiftProcessingArgs> = {
  title: 'Workflows/Gift Processing',
  parameters: {
    layout: 'padded',
  },
  args: {
    scopeMode: 'workspace',
    rowVolume: 16,
    needsAttention: 5,
    readyToProcess: 8,
    failed: 2,
    loading: false,
    showError: false,
    filteredEmpty: false,
    refreshing: false,
    showDrawer: true,
    showBatchRunStatus: false,
    processOutcome: 'none',
  },
  argTypes: {
    scopeMode: { control: 'inline-radio', options: ['workspace', 'parent'] },
    rowVolume: { control: { type: 'number', min: 0, step: 1 } },
    needsAttention: { control: { type: 'number', min: 0, step: 1 } },
    readyToProcess: { control: { type: 'number', min: 0, step: 1 } },
    failed: { control: { type: 'number', min: 0, step: 1 } },
    loading: { control: 'boolean' },
    showError: { control: 'boolean' },
    filteredEmpty: { control: 'boolean' },
    refreshing: { control: 'boolean' },
    showDrawer: { control: 'boolean' },
    showBatchRunStatus: { control: 'boolean' },
    processOutcome: { control: 'inline-radio', options: ['none', 'success', 'error'] },
  },
};

export default meta;

type Story = StoryObj<GiftProcessingArgs>;

function buildRows(
  rowVolume: number,
  needsAttention: number,
  readyToProcess: number,
  failed: number,
): QueueRow[] {
  const total = Math.max(0, Math.floor(rowVolume));
  const attention = Math.max(0, Math.min(total, Math.floor(needsAttention)));
  const ready = Math.max(0, Math.min(total, Math.floor(readyToProcess)));
  const failedCount = Math.max(0, Math.min(total, Math.floor(failed)));
  const rows: QueueRow[] = [];

  for (let i = 0; i < total; i += 1) {
    const id = `stg_${String(i + 1).padStart(3, '0')}`;
    let tone: QueueRow['tone'] = 'info';
    let statusLabel = 'Pending review';
    let blocker: string | undefined;

    if (i < failedCount) {
      tone = 'danger';
      statusLabel = 'Process failed';
      blocker = 'Retry required';
    } else if (i < attention) {
      tone = 'warning';
      statusLabel = 'Needs attention';
      blocker = 'Donor unresolved';
    } else if (i < attention + ready) {
      tone = 'success';
      statusLabel = 'Ready to process';
    }

    rows.push({
      id,
      donor: `Donor ${String(i + 1).padStart(2, '0')}`,
      amount: `£${(75 + i * 12).toFixed(2)}`,
      statusLabel,
      tone,
      blocker,
    });
  }
  return rows;
}

function GiftProcessingWorkflow(args: GiftProcessingArgs): JSX.Element {
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const rows = useMemo(
    () => buildRows(args.rowVolume, args.needsAttention, args.readyToProcess, args.failed),
    [args.rowVolume, args.needsAttention, args.readyToProcess, args.failed],
  );

  const visibleRows = useMemo(() => {
    if (args.loading || args.showError || args.filteredEmpty) {
      return [];
    }
    if (activeFilter === 'all') {
      return rows;
    }
    if (activeFilter === 'attention') {
      return rows.filter((row) => row.tone === 'warning' || row.tone === 'danger');
    }
    if (activeFilter === 'ready') {
      return rows.filter((row) => row.tone === 'success');
    }
    return rows.filter((row) => row.tone === 'danger');
  }, [rows, args.loading, args.showError, args.filteredEmpty, activeFilter]);

  const selectedRow = visibleRows[0] ?? rows[0] ?? null;

  return (
    <div className="f-min-h-[740px] f-bg-canvas f-p-4">
      <QueuePanel className="f-max-w-7xl">
        <SummaryBand>
          <div className="f-space-y-4">
            <div className="f-flex f-flex-col sm:f-flex-row sm:f-items-start sm:f-justify-between f-gap-3">
              <div>
                <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                  {args.scopeMode === 'parent' ? 'Parent scope' : 'Workspace scope'}
                </p>
                <h2 className="f-m-0 f-text-lg f-font-semibold f-text-ink">
                  {args.scopeMode === 'parent' ? 'Gift batch: Autumn Gala 2026' : 'Gift processing queue'}
                </h2>
              </div>
              <div className="f-flex f-gap-2 f-flex-wrap">
                {args.scopeMode === 'parent' ? (
                  <>
                    <button type="button" className="f-btn--ghost">Back to workspace</button>
                    <button type="button" className="f-btn--secondary">Bulk mark ready</button>
                    <button type="button" className="f-btn--primary">Process batch</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="f-btn--secondary">Open batch</button>
                    <button type="button" className="f-btn--primary">Add manual gift</button>
                  </>
                )}
              </div>
            </div>

            <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
              <MetricCard label="In scope" value={rows.length} hint="Current queue slice" />
              <MetricCard
                label="Needs attention"
                value={rows.filter((row) => row.tone === 'warning' || row.tone === 'danger').length}
                tone={rows.some((row) => row.tone === 'warning' || row.tone === 'danger') ? 'warning' : 'default'}
                hint="Requires review"
              />
              <MetricCard
                label="Ready now"
                value={rows.filter((row) => row.tone === 'success').length}
                tone={rows.some((row) => row.tone === 'success') ? 'success' : 'default'}
                hint="Can process immediately"
              />
              <MetricCard
                label="Failed"
                value={rows.filter((row) => row.tone === 'danger').length}
                tone={rows.some((row) => row.tone === 'danger') ? 'danger' : 'default'}
                hint="Retry or investigate"
              />
            </div>

            <div className="f-grid f-grid-cols-1 lg:f-grid-cols-5 f-gap-3">
              <div className="lg:f-col-span-3">
                <FilterChipGroup
                  items={[
                    { id: 'all', label: 'All', count: rows.length, active: activeFilter === 'all', onClick: () => setActiveFilter('all') },
                    {
                      id: 'attention',
                      label: 'Needs attention',
                      count: rows.filter((row) => row.tone === 'warning' || row.tone === 'danger').length,
                      active: activeFilter === 'attention',
                      onClick: () => setActiveFilter('attention'),
                    },
                    {
                      id: 'ready',
                      label: 'Ready',
                      count: rows.filter((row) => row.tone === 'success').length,
                      active: activeFilter === 'ready',
                      onClick: () => setActiveFilter('ready'),
                    },
                    {
                      id: 'failed',
                      label: 'Failed',
                      count: rows.filter((row) => row.tone === 'danger').length,
                      active: activeFilter === 'failed',
                      onClick: () => setActiveFilter('failed'),
                    },
                  ]}
                />
              </div>
              <div className="lg:f-col-span-2">
                <SearchBar
                  label={args.scopeMode === 'parent' ? 'Search in batch' : 'Search queue'}
                  placeholder="Search by donor or staging ID"
                  value={search}
                  onChange={setSearch}
                />
              </div>
            </div>
          </div>
        </SummaryBand>

        <FeedbackLane>
          {args.showBatchRunStatus && args.scopeMode === 'parent' ? (
            <InlineAlert
              tone="info"
              role="status"
              message="Batch run in progress: 18 attempted · 12 processed · 4 deferred · 2 failed."
            />
          ) : null}
          {args.processOutcome === 'success' ? (
            <InlineAlert
              tone="success"
              role="status"
              message="Processed 3 selected records successfully."
            />
          ) : null}
          {args.processOutcome === 'error' ? (
            <InlineAlert
              tone="error"
              role="alert"
              message="Processing failed for 2 records. Review failures and retry."
            />
          ) : null}
        </FeedbackLane>

        <DataQueueTable>
          <thead>
            <tr>
              <th className={operationsVisual.table.headerCell}>Staging ID</th>
              <th className={operationsVisual.table.headerCell}>Donor</th>
              <th className={operationsVisual.table.headerCell}>Amount</th>
              <th className={operationsVisual.table.headerCell}>Eligibility / needs</th>
              <th className={`${operationsVisual.table.headerCell} f-text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {args.loading ? (
              <tr>
                <td className={operationsVisual.table.dataCell} colSpan={5}>Loading gift staging records…</td>
              </tr>
            ) : args.showError ? (
              <tr>
                <td className={operationsVisual.table.dataCell} colSpan={5}>Unable to load gift staging records.</td>
              </tr>
            ) : visibleRows.length === 0 ? (
              <tr>
                <td className={operationsVisual.table.dataCell} colSpan={5}>
                  {args.filteredEmpty ? 'No records match current filters.' : 'No staged gifts available.'}
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => (
                <tr key={row.id} className={operationsVisual.table.row}>
                  <td className={operationsVisual.table.dataCell}>
                    <code className="f-inline-flex f-font-mono f-text-xs f-bg-slate-100 f-text-slate-700 f-rounded f-px-2 f-py-0.5">
                      {row.id}
                    </code>
                  </td>
                  <td className={operationsVisual.table.dataCell}>{row.donor}</td>
                  <td className={operationsVisual.table.dataCell}>
                    <span className="f-font-semibold">{row.amount}</span>
                  </td>
                  <td className={operationsVisual.table.dataCell}>
                    <div className="f-flex f-flex-col f-gap-1">
                      <span className={statusToneClass(row.tone)}>{row.statusLabel}</span>
                      {row.blocker ? <span className="f-text-xs f-text-slate-600">{row.blocker}</span> : null}
                    </div>
                  </td>
                  <RowActionCell>
                    <button type="button" className="f-btn--secondary">Review</button>
                    {row.tone === 'success' ? (
                      <button type="button" className="f-btn--primary">Process now</button>
                    ) : (
                      <button type="button" className="f-btn--ghost">Mark ready</button>
                    )}
                  </RowActionCell>
                </tr>
              ))
            )}
          </tbody>
        </DataQueueTable>
      </QueuePanel>

      <ActionDrawer
        open={args.showDrawer && Boolean(selectedRow)}
        onClose={() => undefined}
        width="wide"
        ariaLabel="Gift processing drawer"
      >
        <div className="drawer-header">
          <div>
            <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">Review</p>
            <h3 className="f-text-xl f-font-semibold f-text-ink f-m-0">{selectedRow?.id ?? 'Staging record'}</h3>
          </div>
          <button type="button" className="f-btn--ghost">Close</button>
        </div>

        <DrawerSection title="Overview">
          <p className="f-m-0 f-text-sm f-text-slate-700">
            Resolve donor/attribution blockers, then process when eligibility is clear.
          </p>
        </DrawerSection>

        <DrawerSection title="Diagnostics">
          <InlineAlert
            tone={selectedRow?.tone === 'danger' ? 'warning' : 'info'}
            role="status"
            message={
              selectedRow?.tone === 'danger'
                ? 'Previous process attempt failed. Update fields and retry.'
                : 'Validation checks passed for selected record.'
            }
          />
        </DrawerSection>

        <ActionFooter
          left={<button type="button" className="f-btn--ghost">Reset changes</button>}
          right={
            <>
              <button type="button" className="f-btn--secondary">Mark ready</button>
              <button type="button" className="f-btn--primary">Process now</button>
            </>
          }
        />
      </ActionDrawer>
    </div>
  );
}

export const ComposedWorkflow: Story = {
  render: (args) => <GiftProcessingWorkflow {...args} />,
};

export const StateCoverageQueue: Story = {
  render: () => (
    <div className="f-grid f-grid-cols-1 xl:f-grid-cols-2 f-gap-4">
      <section className="f-card f-p-4 f-space-y-2">
        <h3 className="f-text-base f-font-semibold f-m-0">Loading</h3>
        <GiftProcessingWorkflow
          scopeMode="workspace"
          rowVolume={0}
          needsAttention={0}
          readyToProcess={0}
          failed={0}
          loading
          showError={false}
          filteredEmpty={false}
          refreshing={false}
          showDrawer={false}
          showBatchRunStatus={false}
          processOutcome="none"
        />
      </section>
      <section className="f-card f-p-4 f-space-y-2">
        <h3 className="f-text-base f-font-semibold f-m-0">Error</h3>
        <GiftProcessingWorkflow
          scopeMode="workspace"
          rowVolume={0}
          needsAttention={0}
          readyToProcess={0}
          failed={0}
          loading={false}
          showError
          filteredEmpty={false}
          refreshing={false}
          showDrawer={false}
          showBatchRunStatus={false}
          processOutcome="none"
        />
      </section>
      <section className="f-card f-p-4 f-space-y-2">
        <h3 className="f-text-base f-font-semibold f-m-0">Filtered empty</h3>
        <GiftProcessingWorkflow
          scopeMode="workspace"
          rowVolume={12}
          needsAttention={3}
          readyToProcess={4}
          failed={1}
          loading={false}
          showError={false}
          filteredEmpty
          refreshing={false}
          showDrawer={false}
          showBatchRunStatus={false}
          processOutcome="none"
        />
      </section>
      <section className="f-card f-p-4 f-space-y-2">
        <h3 className="f-text-base f-font-semibold f-m-0">Ready data</h3>
        <GiftProcessingWorkflow
          scopeMode="workspace"
          rowVolume={12}
          needsAttention={3}
          readyToProcess={6}
          failed={1}
          loading={false}
          showError={false}
          filteredEmpty={false}
          refreshing={false}
          showDrawer={false}
          showBatchRunStatus={false}
          processOutcome="none"
        />
      </section>
    </div>
  ),
};

export const StateCoverageProcessingOutcomes: Story = {
  render: () => (
    <div className="f-space-y-4">
      <GiftProcessingWorkflow
        scopeMode="parent"
        rowVolume={14}
        needsAttention={4}
        readyToProcess={7}
        failed={2}
        loading={false}
        showError={false}
        filteredEmpty={false}
        refreshing={false}
        showDrawer
        showBatchRunStatus
        processOutcome="success"
      />
      <GiftProcessingWorkflow
        scopeMode="parent"
        rowVolume={14}
        needsAttention={4}
        readyToProcess={7}
        failed={2}
        loading={false}
        showError={false}
        filteredEmpty={false}
        refreshing={false}
        showDrawer
        showBatchRunStatus
        processOutcome="error"
      />
    </div>
  ),
};

export const Playground: Story = {
  render: (args) => <GiftProcessingWorkflow {...args} />,
};

