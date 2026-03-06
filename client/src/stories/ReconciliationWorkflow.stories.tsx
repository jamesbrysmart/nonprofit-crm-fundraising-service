import type { Meta, StoryObj } from '@storybook/react';
import { useMemo, useState } from 'react';
import { ActionDrawer } from '../components/operations-shell/ActionDrawer';
import { SummaryBand } from '../components/operations-shell/SummaryBand';
import { ActionFooter } from '../components/ui/ActionFooter';
import { DrawerSection } from '../components/ui/DrawerSection';
import { FilterChipGroup } from '../components/ui/FilterChipGroup';
import { InlineAlert } from '../components/ui/InlineAlert';
import { MetricCard } from '../components/ui/MetricCard';
import { SearchBar } from '../components/ui/SearchBar';
import { PayoutTable } from '../components/reconciliation/PayoutTable';
import type { GiftPayoutRecord } from '../api/giftPayouts';

type ScopeMode = 'workspace' | 'parent';

type ReconciliationArgs = {
  scopeMode: ScopeMode;
  rowVolume: number;
  unresolvedCount: number;
  pendingStagingTotal: number;
  loading: boolean;
  showError: boolean;
  filteredEmpty: boolean;
  refreshing: boolean;
  showDrawer: boolean;
};

const meta: Meta<ReconciliationArgs> = {
  title: 'Workflows/Reconciliation',
  parameters: {
    layout: 'padded',
  },
  args: {
    scopeMode: 'workspace',
    rowVolume: 12,
    unresolvedCount: 5,
    pendingStagingTotal: 14,
    loading: false,
    showError: false,
    filteredEmpty: false,
    refreshing: false,
    showDrawer: true,
  },
  argTypes: {
    scopeMode: {
      control: 'inline-radio',
      options: ['workspace', 'parent'],
    },
    rowVolume: { control: { type: 'number', min: 0, step: 1 } },
    unresolvedCount: { control: { type: 'number', min: 0, step: 1 } },
    pendingStagingTotal: { control: { type: 'number', min: 0, step: 1 } },
    loading: { control: 'boolean' },
    showError: { control: 'boolean' },
    filteredEmpty: { control: 'boolean' },
    refreshing: { control: 'boolean' },
    showDrawer: { control: 'boolean' },
  },
};

export default meta;

type Story = StoryObj<ReconciliationArgs>;

function buildMockPayouts(
  rowVolume: number,
  unresolvedCount: number,
  pendingStagingTotal: number,
): GiftPayoutRecord[] {
  const totalRows = Math.max(0, Math.floor(rowVolume));
  const unresolved = Math.max(0, Math.min(totalRows, Math.floor(unresolvedCount)));
  const pendingTotal = Math.max(0, Math.floor(pendingStagingTotal));

  const unresolvedStatuses: Array<GiftPayoutRecord['status']> = [
    'pending',
    'partially_reconciled',
    'variance',
  ];

  const payouts: GiftPayoutRecord[] = [];
  for (let index = 0; index < totalRows; index += 1) {
    const isUnresolved = index < unresolved;
    const status = isUnresolved
      ? unresolvedStatuses[index % unresolvedStatuses.length]
      : 'reconciled';
    const gross = 350 + index * 27;
    const fee = 8 + (index % 4) * 1.5;
    const matchedGross = status === 'variance' ? gross - 45 : gross;
    const matchedFee = status === 'pending' ? 0 : fee;

    payouts.push({
      id: `payout_${String(index + 1).padStart(3, '0')}`,
      payoutReference: `POUT-${String(1100 + index)}`,
      sourceSystem: index % 2 === 0 ? 'stripe' : 'gocardless',
      depositDate: `2026-03-${String((index % 27) + 1).padStart(2, '0')}`,
      depositGrossAmount: { value: gross, currencyCode: 'GBP' },
      depositFeeAmount: { value: fee, currencyCode: 'GBP' },
      depositNetAmount: { value: gross, currencyCode: 'GBP' },
      matchedGrossAmount: { value: matchedGross, currencyCode: 'GBP' },
      matchedFeeAmount: { value: matchedFee, currencyCode: 'GBP' },
      pendingStagingCount:
        index < pendingTotal
          ? Math.max(1, Math.ceil((pendingTotal - index) / Math.max(1, Math.ceil(totalRows / 4))))
          : 0,
      status,
    });
  }
  return payouts;
}

function countByStatus(rows: GiftPayoutRecord[]): Record<string, number> {
  return rows.reduce<Record<string, number>>((acc, payout) => {
    const status = payout.status ?? 'pending';
    acc[status] = (acc[status] ?? 0) + 1;
    return acc;
  }, {});
}

function ReconciliationWorkflow(args: ReconciliationArgs): JSX.Element {
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedPayoutId, setSelectedPayoutId] = useState<string | null>(null);

  const payouts = useMemo(
    () => buildMockPayouts(args.rowVolume, args.unresolvedCount, args.pendingStagingTotal),
    [args.rowVolume, args.unresolvedCount, args.pendingStagingTotal],
  );

  const statusCounts = useMemo(() => countByStatus(payouts), [payouts]);

  const visibleRows = useMemo(() => {
    if (args.showError || args.loading || args.filteredEmpty) {
      return [];
    }
    if (activeFilter === 'all') {
      return payouts;
    }
    if (activeFilter === 'unresolved') {
      return payouts.filter((row) => row.status !== 'reconciled');
    }
    if (activeFilter === 'variance') {
      return payouts.filter((row) => row.status === 'variance');
    }
    return payouts.filter((row) => row.pendingStagingCount && row.pendingStagingCount > 0);
  }, [payouts, args.showError, args.loading, args.filteredEmpty, activeFilter]);

  const selectedPayout = useMemo(
    () => payouts.find((row) => row.id === selectedPayoutId) ?? payouts[0] ?? null,
    [payouts, selectedPayoutId],
  );

  const unresolvedCount = payouts.filter((row) => row.status !== 'reconciled').length;
  const pendingStaging = payouts.reduce((sum, row) => sum + (row.pendingStagingCount ?? 0), 0);

  return (
    <div className="f-max-w-7xl f-space-y-4">
      <SummaryBand>
        <div className="f-space-y-4">
          <div className="f-flex f-flex-col sm:f-flex-row sm:f-items-start sm:f-justify-between f-gap-3">
            <div>
              <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                {args.scopeMode === 'parent' ? 'Parent scope' : 'Workspace scope'}
              </p>
              <h2 className="f-m-0 f-text-lg f-font-semibold f-text-ink">
                {args.scopeMode === 'parent' ? 'Payout group: Stripe March' : 'Gift payout reconciliation'}
              </h2>
            </div>
            <div className="f-flex f-gap-2 f-flex-wrap">
              <button type="button" className="f-btn--ghost">
                {args.scopeMode === 'parent' ? 'Back to workspace' : 'Scope to parent'}
              </button>
              <button type="button" className="f-btn--secondary">
                {args.refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
              <button type="button" className="f-btn--primary">
                Add payout
              </button>
            </div>
          </div>

          <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
            <MetricCard label="Total payouts" value={payouts.length} hint="Current scope" />
            <MetricCard
              label="Unreconciled"
              value={unresolvedCount}
              tone={unresolvedCount > 0 ? 'warning' : 'default'}
              hint="Need review"
            />
            <MetricCard
              label="Pending staging"
              value={pendingStaging}
              tone={pendingStaging > 0 ? 'warning' : 'default'}
              hint="Awaiting linkage"
            />
            <MetricCard
              label="Variance"
              value={statusCounts.variance ?? 0}
              tone={(statusCounts.variance ?? 0) > 0 ? 'danger' : 'success'}
              hint={(statusCounts.variance ?? 0) > 0 ? 'Investigate differences' : 'No variance cases'}
            />
          </div>

          <div className="f-grid f-grid-cols-1 lg:f-grid-cols-5 f-gap-3">
            <div className="lg:f-col-span-3 f-space-y-2">
              <FilterChipGroup
                items={[
                  {
                    id: 'all',
                    label: 'All',
                    count: payouts.length,
                    active: activeFilter === 'all',
                    onClick: () => setActiveFilter('all'),
                  },
                  {
                    id: 'unresolved',
                    label: 'Unreconciled',
                    count: unresolvedCount,
                    active: activeFilter === 'unresolved',
                    onClick: () => setActiveFilter('unresolved'),
                  },
                  {
                    id: 'variance',
                    label: 'Variance',
                    count: statusCounts.variance ?? 0,
                    active: activeFilter === 'variance',
                    onClick: () => setActiveFilter('variance'),
                  },
                  {
                    id: 'pending-staging',
                    label: 'Pending staging',
                    count: pendingStaging,
                    active: activeFilter === 'pending-staging',
                    onClick: () => setActiveFilter('pending-staging'),
                  },
                ]}
              />
            </div>
            <div className="lg:f-col-span-2">
              <SearchBar
                label="Search payouts"
                placeholder="Search by reference or payout ID"
                value={search}
                onChange={setSearch}
              />
            </div>
          </div>
        </div>
      </SummaryBand>

      {args.filteredEmpty ? (
        <InlineAlert
          tone="info"
          role="status"
          message="No payouts match current filters. Adjust filters or clear scope."
        />
      ) : null}

      <PayoutTable
        payouts={visibleRows}
        loading={args.loading}
        error={args.showError ? 'Unable to load payouts right now.' : null}
        onSelect={(payout) => {
          setSelectedPayoutId(payout.id);
        }}
      />

      <ActionDrawer
        open={args.showDrawer && Boolean(selectedPayout)}
        onClose={() => setSelectedPayoutId(null)}
        width="wide"
        ariaLabel="Reconciliation review drawer"
      >
        <div className="drawer-header">
          <div>
            <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
              Reconciliation review
            </p>
            <h3 className="f-text-xl f-font-semibold f-text-ink f-m-0">
              {selectedPayout?.payoutReference ?? 'Payout'}
            </h3>
          </div>
          <button type="button" className="f-btn--ghost" onClick={() => setSelectedPayoutId(null)}>
            Close
          </button>
        </div>

        <DrawerSection title="Status">
          <InlineAlert
            tone={selectedPayout?.status === 'variance' ? 'warning' : 'info'}
            role="status"
            message={
              selectedPayout?.status === 'variance'
                ? 'Variance detected. Confirm expected fee totals before marking reconciled.'
                : 'Review linked gifts and update payout status when ready.'
            }
          />
        </DrawerSection>

        <DrawerSection title="Actions">
          <p className="f-m-0 f-text-sm f-text-slate-700">
            Link gifts, confirm variances, then mark this payout as reconciled.
          </p>
        </DrawerSection>

        <ActionFooter
          left={<button type="button" className="f-btn--ghost">Reset changes</button>}
          right={
            <>
              <button type="button" className="f-btn--secondary">Mark partially reconciled</button>
              <button type="button" className="f-btn--primary">Mark reconciled</button>
            </>
          }
        />
      </ActionDrawer>
    </div>
  );
}

export const ComposedWorkflow: Story = {
  render: (args) => <ReconciliationWorkflow {...args} />,
};

export const StateCoverageQueue: Story = {
  render: () => {
    const sample = buildMockPayouts(6, 3, 5);
    return (
      <div className="f-grid f-grid-cols-1 xl:f-grid-cols-2 f-gap-4">
        <section className="f-card f-p-4 f-space-y-3">
          <h3 className="f-m-0 f-text-base f-font-semibold f-text-ink">Loading</h3>
          <PayoutTable payouts={[]} loading error={null} onSelect={() => undefined} />
        </section>
        <section className="f-card f-p-4 f-space-y-3">
          <h3 className="f-m-0 f-text-base f-font-semibold f-text-ink">Error</h3>
          <PayoutTable payouts={[]} loading={false} error="Failed to fetch payout data." onSelect={() => undefined} />
        </section>
        <section className="f-card f-p-4 f-space-y-3">
          <h3 className="f-m-0 f-text-base f-font-semibold f-text-ink">Empty</h3>
          <PayoutTable payouts={[]} loading={false} error={null} onSelect={() => undefined} />
        </section>
        <section className="f-card f-p-4 f-space-y-3">
          <h3 className="f-m-0 f-text-base f-font-semibold f-text-ink">With data</h3>
          <PayoutTable payouts={sample} loading={false} error={null} onSelect={() => undefined} />
        </section>
      </div>
    );
  },
};

export const StatusFilterStates: Story = {
  render: () => {
    const [active, setActive] = useState('all');
    return (
      <div className="f-max-w-4xl f-space-y-3">
        <p className="f-m-0 f-text-sm f-text-slate-600">
          Example filter language and count treatment for reconciliation queue controls.
        </p>
        <FilterChipGroup
          items={[
            { id: 'all', label: 'All', count: 42, active: active === 'all', onClick: () => setActive('all') },
            {
              id: 'pending',
              label: 'Pending',
              count: 9,
              active: active === 'pending',
              onClick: () => setActive('pending'),
            },
            {
              id: 'partially',
              label: 'Partially reconciled',
              count: 7,
              active: active === 'partially',
              onClick: () => setActive('partially'),
            },
            {
              id: 'variance',
              label: 'Variance',
              count: 3,
              active: active === 'variance',
              onClick: () => setActive('variance'),
            },
            {
              id: 'reconciled',
              label: 'Reconciled',
              count: 23,
              active: active === 'reconciled',
              onClick: () => setActive('reconciled'),
            },
          ]}
        />
      </div>
    );
  },
};

export const StateCoverageDrawer: Story = {
  render: () => (
    <div className="f-space-y-4">
      <InlineAlert tone="info" role="status" message="Drawer opened from reconciliation row action." />
      <ReconciliationWorkflow
        scopeMode="workspace"
        rowVolume={10}
        unresolvedCount={6}
        pendingStagingTotal={12}
        loading={false}
        showError={false}
        filteredEmpty={false}
        refreshing={false}
        showDrawer
      />
    </div>
  ),
};

export const Playground: Story = {
  render: (args) => <ReconciliationWorkflow {...args} />,
};
