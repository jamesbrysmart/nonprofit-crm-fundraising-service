import type { Meta, StoryObj } from '@storybook/react';
import { useEffect, useMemo, useState } from 'react';
import { ActionDrawer } from '../components/operations-shell/ActionDrawer';
import { QueuePanel } from '../components/operations-shell/QueuePanel';
import { SummaryBand } from '../components/operations-shell/SummaryBand';
import { ActionFooter } from '../components/ui/ActionFooter';
import { AppliedFilterChips } from '../components/ui/AppliedFilterChips';
import { DataQueueTable } from '../components/ui/DataQueueTable';
import { DrawerSection } from '../components/ui/DrawerSection';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterChipGroup } from '../components/ui/FilterChipGroup';
import { InlineAlert } from '../components/ui/InlineAlert';
import { MetricCard } from '../components/ui/MetricCard';
import { PaginationControls } from '../components/ui/PaginationControls';
import { RowActionCell } from '../components/ui/RowActionCell';
import { SearchBar } from '../components/ui/SearchBar';
import { operationsVisual } from '../components/ui/operationsVisual';

type SurfaceMode = 'table' | 'cards';
type ScopeMode = 'workspace' | 'parent';
type BrowserFilter = 'all' | 'actionable' | 'attention' | 'complete';
type SortMode = 'updated-desc' | 'name-asc' | 'amount-desc';
type RecordTone = 'default' | 'success' | 'warning' | 'danger';

type StoryArgs = {
  surface: SurfaceMode;
  scopeMode: ScopeMode;
  rowCount: number;
  loading: boolean;
  showError: boolean;
  filteredEmpty: boolean;
};

type DemoRecord = {
  id: string;
  name: string;
  owner: string;
  category: string;
  amount: number;
  updatedLabel: string;
  statusLabel: string;
  tone: RecordTone;
  summary: string;
};

const meta: Meta<StoryArgs> = {
  title: 'Patterns/Record Browser Shell',
  parameters: {
    layout: 'fullscreen',
  },
  args: {
    surface: 'table',
    scopeMode: 'workspace',
    rowCount: 47,
    loading: false,
    showError: false,
    filteredEmpty: false,
  },
  argTypes: {
    surface: {
      control: 'inline-radio',
      options: ['table', 'cards'],
    },
    scopeMode: {
      control: 'inline-radio',
      options: ['workspace', 'parent'],
    },
    rowCount: { control: { type: 'number', min: 0, step: 1 } },
    loading: { control: 'boolean' },
    showError: { control: 'boolean' },
    filteredEmpty: { control: 'boolean' },
  },
};

export default meta;

type Story = StoryObj<StoryArgs>;

const categories = ['Direct mail', 'Major donor', 'Event', 'Email'];
const owners = ['Alice Ng', 'Ben Carter', 'Jas Singh', 'Maya Patel'];

const toneChipClass: Record<RecordTone, string> = {
  default: 'f-border-slate-200 f-bg-slate-100 f-text-slate-700',
  success: 'f-border-emerald-200 f-bg-emerald-50 f-text-emerald-700',
  warning: 'f-border-amber-200 f-bg-amber-50 f-text-amber-700',
  danger: 'f-border-rose-200 f-bg-rose-50 f-text-rose-700',
};

function buildRecords(count: number): DemoRecord[] {
  const safeCount = Math.max(0, Math.floor(count));

  return Array.from({ length: safeCount }, (_, index) => {
    const tone: RecordTone =
      index % 7 === 0 ? 'danger' : index % 4 === 0 ? 'warning' : index % 3 === 0 ? 'success' : 'default';
    const amount = 125 + index * 37;
    const category = categories[index % categories.length];
    const owner = owners[index % owners.length];
    const statusLabel =
      tone === 'danger'
        ? 'Blocked'
        : tone === 'warning'
          ? 'Needs attention'
          : tone === 'success'
            ? 'Actionable'
            : 'In review';

    return {
      id: `rec_${String(index + 1).padStart(3, '0')}`,
      name: `${category} appeal ${index + 1}`,
      owner,
      category,
      amount,
      updatedLabel: `${(index % 9) + 1}h ago`,
      statusLabel,
      tone,
      summary:
        tone === 'danger'
          ? 'Blocking issue still unresolved.'
          : tone === 'warning'
            ? 'Requires manual review before progress.'
            : tone === 'success'
              ? 'Ready for next action now.'
              : 'Routine review in progress.',
    };
  });
}

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function RecordBrowserShellDemo(args: StoryArgs): JSX.Element {
  const [activeFilter, setActiveFilter] = useState<BrowserFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortMode>('updated-desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  const allRecords = useMemo(() => buildRecords(args.rowCount), [args.rowCount]);

  const filteredRecords = useMemo(() => {
    if (args.loading || args.showError || args.filteredEmpty) {
      return [];
    }

    const normalizedSearch = search.trim().toLowerCase();
    let records = allRecords;

    if (activeFilter === 'actionable') {
      records = records.filter((record) => record.tone === 'success');
    } else if (activeFilter === 'attention') {
      records = records.filter((record) => record.tone === 'warning' || record.tone === 'danger');
    } else if (activeFilter === 'complete') {
      records = records.filter((record) => record.tone === 'default');
    }

    if (normalizedSearch) {
      records = records.filter((record) =>
        [record.id, record.name, record.owner, record.category].join(' ').toLowerCase().includes(normalizedSearch),
      );
    }

    const next = [...records];
    if (sort === 'name-asc') {
      next.sort((left, right) => left.name.localeCompare(right.name));
    } else if (sort === 'amount-desc') {
      next.sort((left, right) => right.amount - left.amount);
    } else {
      next.sort((left, right) => right.id.localeCompare(left.id));
    }

    return next;
  }, [allRecords, args.filteredEmpty, args.loading, args.showError, search, activeFilter, sort]);

  useEffect(() => {
    setPage(1);
  }, [search, activeFilter, sort, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  useEffect(() => {
    if (selectedRecordId && !filteredRecords.some((record) => record.id === selectedRecordId)) {
      setSelectedRecordId(null);
    }
  }, [filteredRecords, selectedRecordId]);

  const selectedRecord =
    pagedRecords.find((record) => record.id === selectedRecordId) ??
    filteredRecords.find((record) => record.id === selectedRecordId) ??
    null;

  const attentionCount = allRecords.filter((record) => record.tone === 'warning' || record.tone === 'danger').length;
  const actionableCount = allRecords.filter((record) => record.tone === 'success').length;
  const completeCount = allRecords.filter((record) => record.tone === 'default').length;
  const totalAmount = filteredRecords.reduce((sum, record) => sum + record.amount, 0);

  const activeChips = [
    ...(activeFilter !== 'all'
      ? [
          {
            id: 'filter',
            label:
              activeFilter === 'actionable'
                ? 'Filter: Actionable'
                : activeFilter === 'attention'
                  ? 'Filter: Needs attention'
                  : 'Filter: In review',
            onClear: () => setActiveFilter('all' as BrowserFilter),
          },
        ]
      : []),
    ...(search.trim().length > 0
      ? [
          {
            id: 'search',
            label: `Search: "${search.trim()}"`,
            onClear: () => setSearch(''),
          },
        ]
      : []),
    ...(sort !== 'updated-desc'
      ? [
          {
            id: 'sort',
            label:
              sort === 'name-asc' ? 'Sort: Name A-Z' : 'Sort: Amount high-low',
            onClear: () => setSort('updated-desc'),
          },
        ]
      : []),
  ];

  const showEmpty = !args.loading && !args.showError && filteredRecords.length === 0;

  return (
    <div className="f-min-h-screen f-bg-canvas f-p-6">
      <QueuePanel className="f-max-w-7xl">
        <SummaryBand>
          <div className="f-space-y-4">
            {args.scopeMode === 'parent' ? (
              <InlineAlert
                tone="info"
                role="status"
                message={`Scoped to parent record: Spring Appeal 2026 (${allRecords.length} records).`}
              />
            ) : null}

            <div className="f-flex f-flex-col lg:f-flex-row lg:f-items-start lg:f-justify-between f-gap-3">
              <div className="f-space-y-1">
                <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                  {args.scopeMode === 'parent' ? 'Parent scope' : 'Workspace scope'}
                </p>
                <h2 className="f-m-0 f-text-lg f-font-semibold f-text-ink">
                  {args.scopeMode === 'parent' ? 'Appeal record browser' : 'Fundraising record browser'}
                </h2>
                <p className="f-m-0 f-text-sm f-text-slate-600">
                  Use one calm shell for scanning, narrowing, paging, and opening review in the drawer.
                </p>
              </div>

              <div className="f-flex f-gap-2 f-flex-wrap">
                <button type="button" className="f-btn--ghost">
                  {args.scopeMode === 'parent' ? 'Back to workspace' : 'Refresh'}
                </button>
                <button type="button" className="f-btn--secondary">
                  {args.surface === 'cards' ? 'Card surface' : 'Table surface'}
                </button>
                <button type="button" className="f-btn--primary">
                  New record
                </button>
              </div>
            </div>

            <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
              <MetricCard label="In scope" value={filteredRecords.length} hint="After search and filters" />
              <MetricCard
                label="Needs attention"
                value={attentionCount}
                tone={attentionCount > 0 ? 'warning' : 'default'}
                hint="Warning and blocked records"
              />
              <MetricCard
                label="Actionable"
                value={actionableCount}
                tone={actionableCount > 0 ? 'success' : 'default'}
                hint="Ready for next step"
              />
              <MetricCard
                label="Value in view"
                value={formatMoney(totalAmount)}
                hint="Current filtered result set"
              />
            </div>

            <div className="f-grid f-grid-cols-1 lg:f-grid-cols-[minmax(0,1.4fr)_minmax(220px,0.8fr)_minmax(220px,0.8fr)] f-gap-3">
              <div className="f-space-y-2">
                <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                  Filter scope
                </p>
                <FilterChipGroup
                  items={[
                    {
                      id: 'all',
                      label: 'All records',
                      count: allRecords.length,
                      active: activeFilter === 'all',
                      onClick: () => setActiveFilter('all'),
                    },
                    {
                      id: 'attention',
                      label: 'Needs attention',
                      count: attentionCount,
                      active: activeFilter === 'attention',
                      onClick: () => setActiveFilter('attention'),
                    },
                    {
                      id: 'actionable',
                      label: 'Actionable',
                      count: actionableCount,
                      active: activeFilter === 'actionable',
                      onClick: () => setActiveFilter('actionable'),
                    },
                    {
                      id: 'complete',
                      label: 'In review',
                      count: completeCount,
                      active: activeFilter === 'complete',
                      onClick: () => setActiveFilter('complete'),
                    },
                  ]}
                />
              </div>

              <div>
                <div className="f-field">
                  <label className="f-field-label">Sort</label>
                  <select
                    className="f-input"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortMode)}
                  >
                    <option value="updated-desc">Updated newest</option>
                    <option value="name-asc">Name A-Z</option>
                    <option value="amount-desc">Amount high-low</option>
                  </select>
                </div>
              </div>

              <div>
                <SearchBar
                  label={args.scopeMode === 'parent' ? 'Search parent scope' : 'Search workspace'}
                  placeholder="Search by record, owner, or category"
                  value={search}
                  onChange={setSearch}
                />
              </div>
            </div>

            <AppliedFilterChips
              items={activeChips}
              onClearAll={
                activeChips.length > 0
                  ? () => {
                      setActiveFilter('all');
                      setSearch('');
                      setSort('updated-desc');
                    }
                  : undefined
              }
            />
          </div>
        </SummaryBand>

        {args.showError ? (
          <InlineAlert tone="error" role="alert" message="Unable to load records right now. Retry or adjust the source query." />
        ) : null}

        {args.surface === 'table' ? (
          <DataQueueTable>
            <thead>
              <tr>
                <th className={operationsVisual.table.headerCell}>Record</th>
                <th className={operationsVisual.table.headerCell}>Owner</th>
                <th className={operationsVisual.table.headerCell}>Category</th>
                <th className={operationsVisual.table.headerCell}>Value</th>
                <th className={operationsVisual.table.headerCell}>Status</th>
                <th className={`${operationsVisual.table.headerCell} f-text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {args.loading ? (
                <tr>
                  <td className={operationsVisual.table.dataCell} colSpan={6}>
                    Loading records…
                  </td>
                </tr>
              ) : args.showError ? (
                <tr>
                  <td className={operationsVisual.table.dataCell} colSpan={6}>
                    Records could not be loaded.
                  </td>
                </tr>
              ) : showEmpty ? (
                <tr>
                  <td className={operationsVisual.table.dataCell} colSpan={6}>
                    {args.filteredEmpty
                      ? 'No records match the current search and filter combination.'
                      : 'No records available yet.'}
                  </td>
                </tr>
              ) : (
                pagedRecords.map((record) => (
                  <tr key={record.id} className={operationsVisual.table.row}>
                    <td className={operationsVisual.table.dataCell}>
                      <div className="f-space-y-1">
                        <p className="f-m-0 f-font-semibold f-text-ink">{record.name}</p>
                        <p className="f-m-0 f-text-xs f-text-slate-500">{record.id} · Updated {record.updatedLabel}</p>
                      </div>
                    </td>
                    <td className={operationsVisual.table.dataCell}>{record.owner}</td>
                    <td className={operationsVisual.table.dataCell}>{record.category}</td>
                    <td className={operationsVisual.table.dataCell}>
                      <span className="f-font-semibold">{formatMoney(record.amount)}</span>
                    </td>
                    <td className={operationsVisual.table.dataCell}>
                      <span
                        className={`f-inline-flex f-items-center f-rounded-full f-border f-px-2.5 f-py-1 f-text-[11px] f-font-semibold ${toneChipClass[record.tone]}`}
                      >
                        {record.statusLabel}
                      </span>
                    </td>
                    <RowActionCell>
                      <button
                        type="button"
                        className="f-btn--secondary"
                        onClick={() => setSelectedRecordId(record.id)}
                      >
                        Review
                      </button>
                    </RowActionCell>
                  </tr>
                ))
              )}
            </tbody>
          </DataQueueTable>
        ) : args.loading ? (
          <div className="f-state-block">Loading records…</div>
        ) : args.showError ? null : showEmpty ? (
          <EmptyState
            message={
              args.filteredEmpty
                ? 'No records match the current search and filter combination.'
                : 'No records available yet.'
            }
          />
        ) : (
          <section className="f-grid f-grid-cols-1 xl:f-grid-cols-2 f-gap-3">
            {pagedRecords.map((record) => (
              <button
                key={record.id}
                type="button"
                className="f-w-full f-text-left f-rounded-xl f-border f-border-slate-200 f-bg-white f-p-4 hover:f-border-slate-300 hover:f-bg-slate-50/70"
                onClick={() => setSelectedRecordId(record.id)}
              >
                <div className="f-flex f-items-start f-justify-between f-gap-3">
                  <div className="f-space-y-1">
                    <p className="f-m-0 f-font-semibold f-text-ink">{record.name}</p>
                    <p className="f-m-0 f-text-xs f-text-slate-500">
                      {record.id} · {record.category} · {record.owner}
                    </p>
                  </div>
                  <span
                    className={`f-inline-flex f-items-center f-rounded-full f-border f-px-2.5 f-py-1 f-text-[11px] f-font-semibold ${toneChipClass[record.tone]}`}
                  >
                    {record.statusLabel}
                  </span>
                </div>

                <p className="f-m-0 f-mt-3 f-text-sm f-text-slate-600">{record.summary}</p>

                <div className="f-mt-3 f-grid f-grid-cols-2 f-gap-2">
                  <div className="f-rounded-lg f-bg-slate-50 f-px-3 f-py-2">
                    <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      Value
                    </p>
                    <p className="f-m-0 f-mt-1 f-text-sm f-font-semibold f-text-ink">
                      {formatMoney(record.amount)}
                    </p>
                  </div>
                  <div className="f-rounded-lg f-bg-slate-50 f-px-3 f-py-2">
                    <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      Updated
                    </p>
                    <p className="f-m-0 f-mt-1 f-text-sm f-font-semibold f-text-ink">
                      {record.updatedLabel}
                    </p>
                  </div>
                </div>

                <div className="f-mt-3 f-flex f-items-center f-justify-end">
                  <span className="f-text-xs f-font-semibold f-text-primary">Review record</span>
                </div>
              </button>
            ))}
          </section>
        )}

        {!args.loading && !args.showError ? (
          <PaginationControls
            page={currentPage}
            pageSize={pageSize}
            totalItems={filteredRecords.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="records"
          />
        ) : null}
      </QueuePanel>

      <ActionDrawer
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecordId(null)}
        width="wide"
        ariaLabel="Record review drawer"
      >
        <div className="drawer-header">
          <div>
            <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
              Record review
            </p>
            <h3 className="f-text-xl f-font-semibold f-text-ink f-m-0">
              {selectedRecord?.name ?? 'Record'}
            </h3>
          </div>
          <button type="button" className="f-btn--ghost" onClick={() => setSelectedRecordId(null)}>
            Close
          </button>
        </div>

        <DrawerSection title="Overview">
          <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-3">
            <MetricCard label="Value" value={selectedRecord ? formatMoney(selectedRecord.amount) : '—'} />
            <MetricCard label="Status" value={selectedRecord?.statusLabel ?? '—'} />
          </div>
        </DrawerSection>

        <DrawerSection title="Context">
          <InlineAlert
            tone={
              selectedRecord?.tone === 'danger'
                ? 'error'
                : selectedRecord?.tone === 'warning'
                  ? 'warning'
                  : 'info'
            }
            role="status"
            message={selectedRecord?.summary ?? 'Select a record to review.'}
          />
        </DrawerSection>

        <DrawerSection title="Why This Pattern Exists">
          <p className="f-m-0 f-text-sm f-text-slate-700">
            The page stays calm for scan, search, filter, sort, and pagination. Rich inspection and actions happen here in the drawer.
          </p>
        </DrawerSection>

        <ActionFooter
          left={
            <button type="button" className="f-btn--ghost" onClick={() => setSelectedRecordId(null)}>
              Close
            </button>
          }
          right={
            <>
              <button type="button" className="f-btn--secondary">
                Secondary action
              </button>
              <button type="button" className="f-btn--primary">
                Primary action
              </button>
            </>
          }
        />
      </ActionDrawer>
    </div>
  );
}

export const Playground: Story = {
  render: (args) => <RecordBrowserShellDemo {...args} />,
};

export const TableSurface: Story = {
  args: {
    surface: 'table',
  },
  render: (args) => <RecordBrowserShellDemo {...args} />,
};

export const CardSurface: Story = {
  args: {
    surface: 'cards',
    scopeMode: 'parent',
  },
  render: (args) => <RecordBrowserShellDemo {...args} />,
};
