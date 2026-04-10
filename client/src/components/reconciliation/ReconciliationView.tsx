import { useEffect, useMemo, useState } from 'react';
import { GiftPayoutRecord } from '../../api';
import { useGiftPayouts, GiftPayoutFilters } from '../../hooks/useGiftPayouts';
import { RecordWorkspaceControls } from '../operations-shell/RecordWorkspaceControls';
import { RecordWorkspaceHeader } from '../operations-shell/RecordWorkspaceHeader';
import { RecordResultsSurface } from '../operations-shell/RecordResultsSurface';
import { SummaryBand } from '../operations-shell/SummaryBand';
import { AddPayoutDrawer } from './AddPayoutDrawer';
import { PayoutDrawer } from './PayoutDrawer';
import { PayoutTable } from './PayoutTable';
import { AppliedFilterChips } from '../ui/AppliedFilterChips';
import { FilterChipGroup } from '../ui/FilterChipGroup';
import { MetricCard } from '../ui/MetricCard';
import { PaginationControls } from '../ui/PaginationControls';
import { SearchBar } from '../ui/SearchBar';

const STATUS_FILTERS = [
  { value: 'pending', label: 'Pending' },
  { value: 'partially_reconciled', label: 'Partially reconciled' },
  { value: 'reconciled', label: 'Reconciled' },
  { value: 'variance', label: 'Variance' },
];

const DEFAULT_SORT = 'depositDate:desc';
const SORT_OPTIONS = [
  { value: 'depositDate:desc', label: 'Deposit date (newest)' },
  { value: 'depositDate:asc', label: 'Deposit date (oldest)' },
  { value: 'depositNetAmount.value:desc', label: 'Deposit net (high to low)' },
  { value: 'depositNetAmount.value:asc', label: 'Deposit net (low to high)' },
  { value: 'payoutReference:asc', label: 'Reference (A-Z)' },
];

export function ReconciliationView(): JSX.Element {
  const [filters, setFilters] = useState<GiftPayoutFilters>({ sort: DEFAULT_SORT });
  const [searchValue, setSearchValue] = useState('');
  const [selectedPayout, setSelectedPayout] = useState<GiftPayoutRecord | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { payouts, loading, error, refreshing, refresh } = useGiftPayouts(filters);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    payouts.forEach((payout) => {
      const status = payout.status ?? 'pending';
      counts[status] = (counts[status] ?? 0) + 1;
    });
    return counts;
  }, [payouts]);

  const unresolvedCount = useMemo(
    () => payouts.filter((payout) => payout.status !== 'reconciled').length,
    [payouts],
  );

  const pendingStagingTotal = useMemo(
    () => payouts.reduce((sum, payout) => sum + (payout.pendingStagingCount ?? 0), 0),
    [payouts],
  );

  const sourceSummary = useMemo(() => {
    const summary = new Map<string, number>();
    payouts.forEach((payout) => {
      const label = payout.sourceSystem?.trim() || 'Unknown';
      summary.set(label, (summary.get(label) ?? 0) + 1);
    });
    return Array.from(summary.entries()).map(([label, count]) => ({ label, count }));
  }, [payouts]);

  const toggleStatus = (value: string) => {
    setFilters((prev) => {
      const current = prev.statuses ?? [];
      const next = current.includes(value)
        ? current.filter((status) => status !== value)
        : [...current, value];
      return {
        ...prev,
        statuses: next.length > 0 ? next : undefined,
      };
    });
  };

  const toggleSource = (value: string) => {
    setFilters((prev) => {
      const current = prev.sourceSystems ?? [];
      const next = current.includes(value)
        ? current.filter((source) => source !== value)
        : [...current, value];
      return {
        ...prev,
        sourceSystems: next.length > 0 ? next : undefined,
      };
    });
  };

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const trimmed = searchValue.trim();
      setFilters((prev) => ({
        ...prev,
        search: trimmed.length > 0 ? trimmed : undefined,
      }));
    }, 250);

    return () => window.clearTimeout(handle);
  }, [searchValue]);

  useEffect(() => {
    setPage(1);
  }, [
    filters.search,
    filters.sort,
    (filters.statuses ?? []).join('|'),
    (filters.sourceSystems ?? []).join('|'),
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(payouts.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedPayouts = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return payouts.slice(startIndex, startIndex + pageSize);
  }, [payouts, currentPage, pageSize]);

  const activeFilterChips = useMemo(
    () => [
      ...(filters.statuses ?? []).map((status) => ({
        id: `status-${status}`,
        label: `Status: ${STATUS_FILTERS.find((item) => item.value === status)?.label ?? status}`,
        onClear: () => toggleStatus(status),
      })),
      ...(filters.sourceSystems ?? []).map((source) => ({
        id: `source-${source}`,
        label: `Source: ${source}`,
        onClear: () => toggleSource(source),
      })),
      ...(filters.search
        ? [
            {
              id: 'search',
              label: `Search: "${filters.search}"`,
              onClear: () => setSearchValue(''),
            },
          ]
        : []),
      ...(filters.sort && filters.sort !== DEFAULT_SORT
        ? [
            {
              id: 'sort',
              label: `Sort: ${SORT_OPTIONS.find((option) => option.value === filters.sort)?.label ?? filters.sort}`,
              onClear: () =>
                setFilters((prev) => ({
                  ...prev,
                  sort: DEFAULT_SORT,
                })),
            },
          ]
        : []),
    ],
    [filters.search, filters.sort, filters.sourceSystems, filters.statuses],
  );

  const hasActiveFilters =
    activeFilterChips.length > 0;

  const clearFilters = () => {
    setFilters({ sort: DEFAULT_SORT });
    setSearchValue('');
  };

  return (
    <section className="f-space-y-4">
      <SummaryBand>
        <div className="f-space-y-3">
          <RecordWorkspaceHeader
            title="Payout review"
            actions={
              <>
                <button
                  type="button"
                  className="f-btn--ghost"
                  onClick={() => {
                    void refresh();
                  }}
                  disabled={loading || refreshing}
                >
                  {refreshing ? 'Refreshing…' : 'Refresh'}
                </button>
                <button type="button" className="f-btn--primary" onClick={() => setIsAddOpen(true)}>
                  Add payout
                </button>
              </>
            }
          />

          <div className="f-grid f-grid-cols-2 xl:f-grid-cols-4 f-gap-2">
            <MetricCard label="Payouts in view" value={payouts.length} hint="Current search and filter scope" />
            <MetricCard
              label="Unreconciled"
              value={unresolvedCount}
              tone={unresolvedCount > 0 ? 'warning' : 'default'}
              hint="Need review"
            />
            <MetricCard
              label="Pending staging"
              value={pendingStagingTotal}
              tone={pendingStagingTotal > 0 ? 'warning' : 'default'}
              hint="Awaiting linkage"
            />
            <MetricCard
              label="Variance"
              value={statusCounts.variance ?? 0}
              tone={(statusCounts.variance ?? 0) > 0 ? 'danger' : 'success'}
              hint={(statusCounts.variance ?? 0) > 0 ? 'Investigate differences' : 'No variance cases'}
            />
          </div>

          <RecordWorkspaceControls
            filters={
              <div className="f-space-y-3">
                <div className="f-space-y-2">
                  <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                    Filter scope
                  </p>
                  <FilterChipGroup
                    items={STATUS_FILTERS.map((filter) => ({
                      id: filter.value,
                      label: filter.label,
                      count: statusCounts[filter.value] ?? 0,
                      active: filters.statuses?.includes(filter.value) ?? false,
                      onClick: () => toggleStatus(filter.value),
                    }))}
                  />
                </div>

                {sourceSummary.length > 0 ? (
                  <div className="f-space-y-2">
                    <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      Source systems
                    </p>
                    <FilterChipGroup
                      items={sourceSummary.map(({ label, count }) => ({
                        id: label,
                        label,
                        count,
                        active: filters.sourceSystems?.includes(label) ?? false,
                        onClick: () => toggleSource(label),
                      }))}
                    />
                  </div>
                ) : null}
              </div>
            }
            sort={
              <div className="f-field">
                <label className="f-field-label f-sr-only">Sort</label>
                <select
                  className="f-input f-h-10"
                  value={filters.sort ?? DEFAULT_SORT}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      sort: event.target.value,
                    }))
                  }
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            }
            search={
              <SearchBar
                label="Search payouts"
                placeholder="Search by reference or payout ID"
                value={searchValue}
                onChange={setSearchValue}
                compact
                hideLabel
              />
            }
          />

          <AppliedFilterChips
            items={activeFilterChips}
            onClearAll={hasActiveFilters ? clearFilters : undefined}
          />
        </div>
      </SummaryBand>

      <RecordResultsSurface
        loading={loading}
        error={error}
        isEmpty={pagedPayouts.length === 0}
        loadingMessage="Loading payouts…"
        emptyMessage={
          hasActiveFilters
            ? 'No payouts match the current search and filter combination.'
            : 'No payouts found.'
        }
        pagination={
          <PaginationControls
            page={currentPage}
            pageSize={pageSize}
            totalItems={payouts.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="payouts"
          />
        }
      >
        <PayoutTable payouts={pagedPayouts} onSelect={(payout) => setSelectedPayout(payout)} />
      </RecordResultsSurface>

      <PayoutDrawer
        payout={selectedPayout}
        open={Boolean(selectedPayout)}
        onClose={() => setSelectedPayout(null)}
        onUpdated={async () => {
          await refresh();
        }}
      />

      <AddPayoutDrawer
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onCreated={async () => {
          await refresh();
        }}
      />
    </section>
  );
}
