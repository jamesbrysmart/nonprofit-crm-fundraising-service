import { useMemo } from 'react';
import type { GiftBatchProcessRunSnapshot } from '../../api';
import { SummaryBand } from '../operations-shell/SummaryBand';
import { FilterChipGroup } from '../ui/FilterChipGroup';
import { InlineAlert } from '../ui/InlineAlert';
import { MetricCard } from '../ui/MetricCard';
import { SearchBar } from '../ui/SearchBar';

interface SummaryProps {
  statusSummary: {
    total: number;
    needsAttention: number;
    eligibleNow: number;
    processFailed: number;
    processed: number;
  };
  searchValue: string;
  onSearchChange(value: string): void;
  sortValue: string;
  sortOptions: Array<{ value: string; label: string }>;
  onSortChange(value: string): void;
  columnOptions: Array<{ key: string; label: string; required?: boolean }>;
  visibleColumns: string[];
  onToggleColumn(key: string): void;
  intakeSummary: Array<{ label: string; count: number }>;
  batchSummary: Array<{ id: string; label: string; count: number }>;
  batchDiagnosticsSummary: {
    blockers: Array<{ label: string; count: number }>;
    warnings: Array<{ label: string; count: number }>;
    lowIdentityCount: number;
    total: number;
  } | null;
  activeIntakeSources: string[];
  activeBatchId: string | null;
  hasActiveFilters: boolean;
  actionError: string | null;
  loading: boolean;
  isRefreshing: boolean;
  showDuplicatesOnly: boolean;
  highValueOnly: boolean;
  activeBatchLabel?: string | null;
  batchProcessRun: GiftBatchProcessRunSnapshot | null;
  batchProcessBusy: boolean;
  refresh(): Promise<void>;
  onClearFilters(): void;
  onToggleIntakeSource(label: string): void;
  onSelectBatch(batchId: string): void;
  onToggleDuplicates(): void;
  onToggleHighValue(): void;
  onProcessBatch(): void;
}

const toggleChipBase =
  'f-chip f-text-sm f-font-semibold f-text-slate-700';
const toggleChipActive = 'f-border-primary f-bg-primary/10 f-text-primary';
const filterChipBase =
  'f-inline-flex f-items-center f-gap-2 f-rounded-full f-bg-slate-100 f-text-slate-700 f-text-xs f-font-semibold f-px-3 f-py-1';
const filterChipClear =
  'f-inline-flex f-items-center f-justify-center f-rounded-full f-bg-white f-text-slate-500 f-text-[11px] f-font-bold f-w-4 f-h-4 hover:f-text-slate-700';

export function StagingQueueSummary({
  statusSummary,
  searchValue,
  onSearchChange,
  sortValue,
  sortOptions,
  onSortChange,
  columnOptions,
  visibleColumns,
  onToggleColumn,
  intakeSummary,
  batchSummary,
  batchDiagnosticsSummary,
  activeIntakeSources,
  activeBatchId,
  hasActiveFilters,
  actionError,
  loading,
  isRefreshing,
  showDuplicatesOnly,
  highValueOnly,
  activeBatchLabel,
  batchProcessRun,
  batchProcessBusy,
  refresh,
  onClearFilters,
  onToggleIntakeSource,
  onSelectBatch,
  onToggleDuplicates,
  onToggleHighValue,
  onProcessBatch,
}: SummaryProps): JSX.Element {
  const statusPills = useMemo(
    () => [
      { label: 'Total', value: statusSummary.total },
      { label: 'Needs attention', value: statusSummary.needsAttention },
      { label: 'Eligible now', value: statusSummary.eligibleNow },
      { label: 'Failed', value: statusSummary.processFailed },
      { label: 'Processed', value: statusSummary.processed },
    ],
    [statusSummary],
  );

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onClear: () => void }> = [];
    const trimmedSearch = searchValue.trim();
    if (trimmedSearch.length > 0) {
      chips.push({
        key: 'search',
        label: `Search: "${trimmedSearch}"`,
        onClear: () => onSearchChange(''),
      });
    }
    if (activeIntakeSources.length > 0) {
      activeIntakeSources.forEach((source) => {
        chips.push({
          key: `source-${source}`,
          label: `Source: ${source}`,
          onClear: () => onToggleIntakeSource(source),
        });
      });
    }
    if (activeBatchId) {
      const batchLabel =
        batchSummary.find((batch) => batch.id === activeBatchId)?.label ??
        activeBatchId;
      chips.push({
        key: 'batch',
        label: `Batch: ${batchLabel}`,
        onClear: () => onSelectBatch(activeBatchId),
      });
    }
    if (showDuplicatesOnly) {
      chips.push({
        key: 'duplicates',
        label: 'Duplicates only',
        onClear: () => onToggleDuplicates(),
      });
    }
    if (highValueOnly) {
      chips.push({
        key: 'high-value',
        label: 'High value (≥ £1k)',
        onClear: () => onToggleHighValue(),
      });
    }
    return chips;
  }, [
    searchValue,
    activeIntakeSources,
    activeBatchId,
    batchSummary,
    showDuplicatesOnly,
    highValueOnly,
    onSearchChange,
    onToggleIntakeSource,
    onSelectBatch,
    onToggleDuplicates,
    onToggleHighValue,
  ]);

  const filterCount = activeFilterChips.length;
  const intakeFilterItems = intakeSummary.map(({ label, count }) => ({
    id: label,
    label,
    count,
    active: activeIntakeSources.includes(label),
    onClick: () => onToggleIntakeSource(label),
  }));

  const batchFilterItems = batchSummary.map(({ id, label, count }) => ({
    id,
    label,
    count,
    active: activeBatchId === id,
    onClick: () => onSelectBatch(id),
  }));

  return (
    <SummaryBand>
      <div className="f-flex f-flex-col f-gap-3 lg:f-flex-row lg:f-items-center lg:f-justify-between">
        <div className="f-grid f-grid-cols-2 lg:f-grid-cols-5 f-gap-2 f-flex-1">
          {statusPills.map((pill) => {
            const tone =
              pill.label === 'Failed'
                ? 'danger'
                : pill.label === 'Needs attention'
                  ? 'warning'
                  : pill.label === 'Processed'
                    ? 'success'
                    : 'default';

            return (
              <MetricCard
                key={pill.label}
                label={pill.label}
                value={pill.value}
                tone={tone}
              />
            );
          })}
        </div>
        <div className="f-flex f-flex-wrap f-gap-2">
          {activeBatchId ? (
            <button
              type="button"
              className="f-btn--secondary"
              onClick={onProcessBatch}
              disabled={batchProcessBusy}
              title={
                activeBatchLabel
                  ? `Process/resume selected batch: ${activeBatchLabel}`
                  : 'Process/resume selected batch'
              }
            >
              {batchProcessBusy ? 'Processing batch…' : 'Process/Resume batch'}
            </button>
          ) : null}
          <a
            href="/objects/giftStagings"
            target="_blank"
            rel="noopener noreferrer"
            className="f-btn--ghost"
          >
            Open in Twenty
          </a>
          <button
            type="button"
            className="f-btn--secondary"
            onClick={() => {
              void refresh();
            }}
            disabled={isRefreshing || loading}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {actionError ? (
        <InlineAlert tone="error" role="alert" message={actionError} />
      ) : null}

      <div className="f-flex f-flex-col f-gap-3 lg:f-flex-row lg:f-items-center lg:f-justify-between">
        <div className="f-flex f-flex-wrap f-gap-2 f-items-center">
          <details className="f-disclosure-card">
            <summary className="f-disclosure-summary">
              Filters{filterCount > 0 ? ` (${filterCount})` : ''}
            </summary>
            <div className="f-mt-3 f-space-y-4">
              <SearchBar
                value={searchValue}
                onChange={onSearchChange}
                label="Search"
                placeholder="Search staging records"
              />

              <div>
                <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-mb-1 f-mt-0">
                  Intake sources
                </p>
                {intakeSummary.length === 0 ? (
                  <span className="f-text-sm f-text-slate-500">No intake sources</span>
                ) : (
                  <FilterChipGroup items={intakeFilterItems} />
                )}
              </div>

              {batchSummary.length > 0 ? (
                <div>
                  <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-mb-1 f-mt-0">
                    Gift batches
                  </p>
                  <FilterChipGroup items={batchFilterItems} />
                </div>
              ) : null}

              <div className="f-flex f-flex-wrap f-gap-2">
                <button
                  type="button"
                  className={`${toggleChipBase} ${showDuplicatesOnly ? toggleChipActive : ''}`}
                  onClick={onToggleDuplicates}
                >
                  Duplicates only
                </button>
                <button
                  type="button"
                  className={`${toggleChipBase} ${highValueOnly ? toggleChipActive : ''}`}
                  onClick={onToggleHighValue}
                >
                  High value (≥ £1k)
                </button>
              </div>
            </div>
          </details>

          <div className="f-field">
            <label className="f-field-label">Sort</label>
            <select
              className="f-input"
              value={sortValue}
              onChange={(event) => onSortChange(event.target.value)}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <details className="f-disclosure-card">
          <summary className="f-disclosure-summary">
            Fields
          </summary>
          <div className="f-mt-3 f-space-y-2">
            {columnOptions.map((column) => {
              const checked = visibleColumns.includes(column.key);
              return (
                <label
                  key={column.key}
                  className="f-flex f-items-center f-gap-2 f-text-sm f-text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={column.required}
                    onChange={() => onToggleColumn(column.key)}
                  />
                  <span>{column.label}</span>
                </label>
              );
            })}
          </div>
        </details>
      </div>

      {activeFilterChips.length > 0 ? (
        <div className="f-flex f-flex-wrap f-items-center f-gap-2">
          {activeFilterChips.map((chip) => (
            <span key={chip.key} className={filterChipBase}>
              {chip.label}
              <button
                type="button"
                className={filterChipClear}
                onClick={chip.onClear}
                aria-label={`Clear filter ${chip.label}`}
              >
                ×
              </button>
            </span>
          ))}
          {hasActiveFilters ? (
            <button type="button" className="f-btn--ghost" onClick={onClearFilters}>
              Clear all
            </button>
          ) : null}
        </div>
      ) : null}

      {batchDiagnosticsSummary ? (
        <div className="f-rounded-lg f-border f-border-slate-200 f-bg-slate-50/60 f-px-3 f-py-2 f-text-xs f-text-slate-600">
          <div className="f-flex f-flex-wrap f-gap-2 f-items-center">
            <span className="f-font-semibold">Batch diagnostics</span>
            <span className="f-text-slate-500">({batchDiagnosticsSummary.total} gifts)</span>
          </div>
          <div className="f-flex f-flex-col f-gap-1 f-mt-1">
            {batchDiagnosticsSummary.blockers.length > 0 ? (
              <span>
                Blockers:{' '}
                {batchDiagnosticsSummary.blockers
                  .map(({ label, count }) => `${label} (${count})`)
                  .join(', ')}
              </span>
            ) : (
              <span>Blockers: none</span>
            )}
            {batchDiagnosticsSummary.warnings.length > 0 ? (
              <span>
                Warnings:{' '}
                {batchDiagnosticsSummary.warnings
                  .map(({ label, count }) => `${label} (${count})`)
                  .join(', ')}
              </span>
            ) : (
              <span>Warnings: none</span>
            )}
            {batchDiagnosticsSummary.lowIdentityCount > 0 ? (
              <span>
                Low identity confidence: {batchDiagnosticsSummary.lowIdentityCount}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {batchProcessRun ? (
        <div className="f-rounded-lg f-border f-border-slate-200 f-bg-white f-px-3 f-py-2 f-text-xs f-text-slate-600">
          <div className="f-flex f-flex-wrap f-items-center f-gap-2">
            <span className="f-font-semibold">Batch process run</span>
            <code>{batchProcessRun.runId}</code>
            <span className="f-badge f-bg-slate-200 f-text-ink">
              {batchProcessRun.status.replace(/_/g, ' ')}
            </span>
          </div>
          <div className="f-mt-1">
            Attempted {batchProcessRun.progress.attempted} of{' '}
            {batchProcessRun.progress.totalCandidates}; processed{' '}
            {batchProcessRun.progress.processed}; deferred{' '}
            {batchProcessRun.progress.deferred}; errors {batchProcessRun.progress.errors}
          </div>
          {batchProcessRun.outcomes.length > 0 ? (
            <div className="f-mt-1">
              Recent outcomes:{' '}
              {batchProcessRun.outcomes
                .slice(-5)
                .map((outcome) =>
                  outcome.reason
                    ? `${outcome.stagingId} (${outcome.kind}:${outcome.reason})`
                    : `${outcome.stagingId} (${outcome.kind})`,
                )
                .join(', ')}
            </div>
          ) : null}
        </div>
      ) : null}
    </SummaryBand>
  );
}
