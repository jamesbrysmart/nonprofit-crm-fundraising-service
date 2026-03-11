import { useMemo } from 'react';
import { RecurringAgreementListItem } from '../api';
import {
  AgreementSort,
  getDayDelta,
  isDelinquentAgreement,
  isPausedAgreement,
  useRecurringAgreementBrowser,
  RECURRING_SORT_OPTIONS,
} from '../hooks/useRecurringAgreementBrowser';
import { useStagingDonorHydration } from '../hooks/useStagingDonorHydration';
import { ActionDrawer } from './operations-shell/ActionDrawer';
import { SummaryBand } from './operations-shell/SummaryBand';
import { ActionFooter } from './ui/ActionFooter';
import { AppliedFilterChips } from './ui/AppliedFilterChips';
import { DataQueueTable } from './ui/DataQueueTable';
import { DrawerSection } from './ui/DrawerSection';
import { EmptyState } from './ui/EmptyState';
import { FilterChipGroup } from './ui/FilterChipGroup';
import { InlineAlert } from './ui/InlineAlert';
import { MetricCard } from './ui/MetricCard';
import { PaginationControls } from './ui/PaginationControls';
import { RowActionCell } from './ui/RowActionCell';
import { SearchBar } from './ui/SearchBar';
import { operationsVisual } from './ui/operationsVisual';

type AgreementStatusTone = 'info' | 'success' | 'warning' | 'danger';

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: '2-digit',
});

const currencyFormatters = new Map<string, Intl.NumberFormat>();

function formatAmount(item: RecurringAgreementListItem): string {
  if (typeof item.amountMicros !== 'number') {
    return '—';
  }

  const currency = item.currencyCode ?? 'GBP';
  let formatter = currencyFormatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    currencyFormatters.set(currency, formatter);
  }

  return formatter.format(item.amountMicros / 1_000_000);
}

function formatDate(value?: string): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return dateFormatter.format(date);
}

function toneToAlert(tone: AgreementStatusTone): 'info' | 'warning' | 'error' | 'success' {
  if (tone === 'danger') {
    return 'error';
  }
  if (tone === 'warning') {
    return 'warning';
  }
  if (tone === 'success') {
    return 'success';
  }
  return 'info';
}

function getAgreementHealth(agreement: RecurringAgreementListItem): {
  label: string;
  tone: AgreementStatusTone;
  detail: string;
} {
  const delta = getDayDelta(agreement.nextExpectedAt);

  if (isDelinquentAgreement(agreement)) {
    return {
      label: 'Delinquent',
      tone: 'danger',
      detail: 'Repeated failures or mandate issues need staff attention before this agreement can recover.',
    };
  }

  if (isPausedAgreement(agreement)) {
    return {
      label: 'Paused or canceled',
      tone: 'warning',
      detail: 'This agreement is not expected to produce the next installment until its status changes.',
    };
  }

  if (delta !== null && delta < 0) {
    return {
      label: `Overdue by ${Math.abs(delta)}d`,
      tone: 'warning',
      detail: 'The next expected installment date has passed without a normal active-state progression.',
    };
  }

  if (delta !== null && delta === 0) {
    return {
      label: 'Due today',
      tone: 'info',
      detail: 'The next expected installment lands today, so watch for normal provider progression.',
    };
  }

  if (delta !== null && delta > 0) {
    return {
      label: `Due in ${delta}d`,
      tone: 'info',
      detail: 'The agreement is currently on schedule based on the next expected installment date.',
    };
  }

  return {
    label: agreement.status ?? 'Active',
    tone: 'info',
    detail: 'This agreement has no next expected date yet, so review provider context and agreement status.',
  };
}

export function RecurringAgreementList(): JSX.Element {
  const {
    agreements,
    loading,
    error,
    isRefreshing,
    activeFilter,
    setActiveFilter,
    search,
    setSearch,
    sort,
    setSort,
    page: currentPage,
    pageSize,
    setPage,
    setPageSize,
    selectedAgreement,
    setSelectedAgreementId,
    load,
    summary,
    filteredRows,
    pagedRows,
    activeFilterChips,
    hasActiveFilters,
  } = useRecurringAgreementBrowser();
  const linkedContactIds = useMemo(
    () =>
      Array.from(
        new Set(
          agreements
            .map((agreement) => agreement.donorId ?? agreement.contactId)
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
        ),
      ),
    [agreements],
  );
  const { candidates: hydratedContacts } = useStagingDonorHydration(linkedContactIds);
  const contactById = useMemo(() => {
    const map = new Map<string, (typeof hydratedContacts)[number]>();
    hydratedContacts.forEach((contact) => {
      map.set(contact.id, contact);
    });
    return map;
  }, [hydratedContacts]);

  const selectedLinkedContact = useMemo(
    () =>
      selectedAgreement
        ? contactById.get(selectedAgreement.donorId ?? selectedAgreement.contactId ?? '')
        : undefined,
    [selectedAgreement, contactById],
  );
  const selectedDonorId = selectedAgreement?.donorId ?? selectedAgreement?.contactId ?? null;
  const selectedDonorHref = selectedDonorId
    ? `/object/person/${selectedDonorId}`
    : null;

  return (
    <section className="section-unstyled f-space-y-4">
      <SummaryBand>
        <div className="f-space-y-3">
          <div className="f-flex f-flex-col lg:f-flex-row lg:f-items-center lg:f-justify-between f-gap-3">
            <h2 className="f-m-0 f-text-base f-font-semibold f-text-ink">Agreement exceptions</h2>
            <div className="f-flex f-flex-wrap f-gap-3 f-items-start">
              <a
                href="/objects/recurringAgreements"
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
                  void load('refresh');
                }}
                disabled={isRefreshing || loading}
              >
                {isRefreshing ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
          </div>

          <div className="f-grid f-grid-cols-2 xl:f-grid-cols-4 f-gap-2">
            <MetricCard label="Agreements in view" value={filteredRows.length} hint="Current search and filter scope" />
            <MetricCard
              label="Overdue"
              value={summary.overdue}
              tone={summary.overdue > 0 ? 'warning' : 'default'}
              hint="Missed expected schedule"
            />
            <MetricCard
              label="Paused/Canceled"
              value={summary.paused}
              tone={summary.paused > 0 ? 'warning' : 'default'}
              hint="Not expected to progress"
            />
            <MetricCard
              label="Delinquent"
              value={summary.delinquent}
              tone={summary.delinquent > 0 ? 'danger' : 'success'}
              hint={summary.delinquent > 0 ? 'Needs intervention' : 'No delinquent agreements'}
            />
          </div>

          <div className="f-grid f-grid-cols-1 lg:f-grid-cols-[minmax(0,1.4fr)_minmax(180px,0.7fr)_minmax(220px,0.9fr)] f-gap-2">
            <div className="f-space-y-2">
              <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                Exception buckets
              </p>
              <FilterChipGroup
                items={[
                  {
                    id: 'all',
                    label: 'All agreements',
                    count: summary.total,
                    active: activeFilter === 'all',
                    onClick: () => setActiveFilter('all'),
                  },
                  {
                    id: 'overdue',
                    label: 'Overdue',
                    count: summary.overdue,
                    active: activeFilter === 'overdue',
                    onClick: () => setActiveFilter('overdue'),
                  },
                  {
                    id: 'paused',
                    label: 'Paused/Canceled',
                    count: summary.paused,
                    active: activeFilter === 'paused',
                    onClick: () => setActiveFilter('paused'),
                  },
                  {
                    id: 'delinquent',
                    label: 'Delinquent',
                    count: summary.delinquent,
                    active: activeFilter === 'delinquent',
                    onClick: () => setActiveFilter('delinquent'),
                  },
                ]}
              />
            </div>

            <div className="f-field">
              <label className="f-field-label f-sr-only">Sort</label>
              <select
                className="f-input f-h-10"
                value={sort}
                onChange={(event) => setSort(event.target.value as AgreementSort)}
              >
                {RECURRING_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <SearchBar
                label="Search agreements"
                placeholder="Search by agreement, contact, or provider ref"
                value={search}
                onChange={setSearch}
                compact
                hideLabel
              />
            </div>
          </div>

          <AppliedFilterChips
            items={activeFilterChips}
            onClearAll={
              hasActiveFilters
                ? () => {
                    setActiveFilter('all');
                    setSearch('');
                    setSort('next-expected-asc');
                  }
                : undefined
            }
          />
        </div>
      </SummaryBand>

      {error ? (
        <InlineAlert tone="error" role="alert" message={error} />
      ) : null}

      <DataQueueTable>
        <thead>
          <tr>
            <th className={operationsVisual.table.headerCell}>Agreement</th>
            <th className={operationsVisual.table.headerCell}>Donor</th>
            <th className={operationsVisual.table.headerCell}>Amount</th>
            <th className={operationsVisual.table.headerCell}>Next expected</th>
            <th className={operationsVisual.table.headerCell}>Health</th>
            <th className={operationsVisual.table.headerCell}>Provider</th>
            <th className={`${operationsVisual.table.headerCell} f-text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td className={operationsVisual.table.dataCell} colSpan={7}>
                Loading recurring agreements…
              </td>
            </tr>
          ) : error ? (
            <tr>
              <td className={operationsVisual.table.dataCell} colSpan={7}>
                Agreements could not be loaded right now.
              </td>
            </tr>
          ) : pagedRows.length === 0 ? (
            <tr>
              <td className={operationsVisual.table.dataCell} colSpan={7}>
                {hasActiveFilters
                  ? 'No recurring agreements match the current search and filter combination.'
                  : 'No recurring agreements found.'}
              </td>
            </tr>
          ) : (
            pagedRows.map((agreement) => {
              const health = getAgreementHealth(agreement);
              const linkedDonorId = agreement.donorId ?? agreement.contactId;
              const linkedContact = linkedDonorId
                ? contactById.get(linkedDonorId)
                : undefined;
              return (
                <tr key={agreement.id} className={operationsVisual.table.row}>
                  <td className={operationsVisual.table.dataCell}>
                    <div className="f-space-y-1">
                      <p className="f-m-0 f-font-semibold f-text-ink">{agreement.id}</p>
                      <p className="f-m-0 f-text-xs f-text-slate-500">
                        {agreement.cadence ?? 'No cadence'}
                        {agreement.intervalCount && agreement.intervalCount > 1
                          ? ` · every ${agreement.intervalCount}`
                          : ''}
                      </p>
                    </div>
                  </td>
                  <td className={operationsVisual.table.dataCell}>
                    {linkedContact ? (
                      <div className="f-space-y-1">
                        <p className="f-m-0 f-font-medium f-text-ink">{linkedContact.displayName}</p>
                        <p className="f-m-0 f-text-xs f-text-slate-500">
                          {linkedContact.email ?? agreement.donorId ?? agreement.contactId}
                        </p>
                      </div>
                    ) : agreement.donorName || agreement.donorEmail ? (
                      <div className="f-space-y-1">
                        <p className="f-m-0 f-font-medium f-text-ink">
                          {agreement.donorName ?? 'Linked donor'}
                        </p>
                        <p className="f-m-0 f-text-xs f-text-slate-500">
                          {agreement.donorEmail ?? agreement.donorId ?? 'No email on donor'}
                        </p>
                      </div>
                    ) : agreement.contactName || agreement.contactEmail ? (
                      <div className="f-space-y-1">
                        <p className="f-m-0 f-font-medium f-text-ink">
                          {agreement.contactName ?? 'Linked donor'}
                        </p>
                        <p className="f-m-0 f-text-xs f-text-slate-500">
                          {agreement.contactEmail ?? agreement.contactId ?? 'No email on donor'}
                        </p>
                      </div>
                    ) : agreement.donorId || agreement.contactId ? (
                      <span>Linked donor</span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={operationsVisual.table.dataCell}>
                    <span className="f-font-semibold">{formatAmount(agreement)}</span>
                  </td>
                  <td className={operationsVisual.table.dataCell}>{formatDate(agreement.nextExpectedAt)}</td>
                  <td className={operationsVisual.table.dataCell}>
                    <div className="f-space-y-1">
                      <span className={`f-inline-flex f-items-center f-rounded-full f-border f-px-2.5 f-py-1 f-text-[11px] f-font-semibold ${
                        health.tone === 'danger'
                          ? 'f-border-rose-200 f-bg-rose-50 f-text-rose-700'
                          : health.tone === 'warning'
                            ? 'f-border-amber-200 f-bg-amber-50 f-text-amber-700'
                            : 'f-border-slate-200 f-bg-slate-100 f-text-slate-700'
                      }`}>
                        {health.label}
                      </span>
                      <p className="f-m-0 f-text-xs f-text-slate-500">{agreement.status ?? '—'}</p>
                    </div>
                  </td>
                  <td className={operationsVisual.table.dataCell}>{agreement.provider ?? '—'}</td>
                  <RowActionCell>
                    <button
                      type="button"
                      className="f-btn--secondary"
                      onClick={() => setSelectedAgreementId(agreement.id)}
                    >
                      Review
                    </button>
                  </RowActionCell>
                </tr>
              );
            })
          )}
        </tbody>
      </DataQueueTable>

      {!loading && !error ? (
        <PaginationControls
          page={currentPage}
          pageSize={pageSize}
          totalItems={filteredRows.length}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="agreements"
        />
      ) : null}

      <ActionDrawer
        open={Boolean(selectedAgreement)}
        onClose={() => setSelectedAgreementId(null)}
        width="wide"
        ariaLabel="Recurring agreement review drawer"
      >
        {selectedAgreement ? (
          <>
            <div className="drawer-header">
              <div>
                <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
                  Recurring agreement review
                </p>
                <h3 className="f-text-xl f-font-semibold f-text-ink f-m-0">
                  {selectedAgreement.id}
                </h3>
              </div>
              <button type="button" className="f-btn--ghost" onClick={() => setSelectedAgreementId(null)}>
                Close
              </button>
            </div>

            <DrawerSection title="Health">
              <InlineAlert
                tone={toneToAlert(getAgreementHealth(selectedAgreement).tone)}
                role="status"
                message={getAgreementHealth(selectedAgreement).detail}
              />
            </DrawerSection>

            <DrawerSection title="Overview">
              <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
                <MetricCard label="Amount" value={formatAmount(selectedAgreement)} />
                <MetricCard label="Status" value={selectedAgreement.status ?? '—'} />
                <MetricCard label="Next expected" value={formatDate(selectedAgreement.nextExpectedAt)} />
                <MetricCard
                  label="Auto-process"
                  value={selectedAgreement.autoProcessEnabled ? 'Enabled' : 'Disabled'}
                />
              </div>
            </DrawerSection>

            <DrawerSection title="Agreement Context">
              <dl className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-3">
                <div>
                  <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                    Donor
                  </dt>
                  <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                    {selectedLinkedContact
                      ? selectedLinkedContact.displayName
                      : selectedAgreement.donorName
                        ? selectedAgreement.donorName
                      : selectedAgreement.contactName
                        ? selectedAgreement.contactName
                      : selectedAgreement.donorId || selectedAgreement.contactId
                        ? 'Linked donor'
                        : '—'}
                  </dd>
                  {selectedAgreement.donorId ||
                  selectedAgreement.donorEmail ||
                  selectedAgreement.contactId ||
                  selectedAgreement.contactEmail ? (
                    <p className="f-mt-1 f-mb-0 f-text-xs f-text-slate-500">
                      {selectedLinkedContact?.email ??
                        selectedAgreement.donorEmail ??
                        selectedAgreement.contactEmail ??
                        'No email on donor'}
                      {selectedDonorId ? (
                        <>
                          {' '}
                          · ID <code>{selectedDonorId}</code>
                        </>
                      ) : null}
                    </p>
                  ) : null}
                  {selectedDonorHref ? (
                    <div className="f-mt-2">
                      <a
                        href={selectedDonorHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="f-btn--secondary"
                      >
                        Open donor record
                      </a>
                    </div>
                  ) : null}
                </div>
                <div>
                  <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                    Provider
                  </dt>
                  <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                    {selectedAgreement.provider ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                    Provider agreement
                  </dt>
                  <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                    {selectedAgreement.providerAgreementId ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                    Payment method
                  </dt>
                  <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                    {selectedAgreement.providerPaymentMethodId ?? '—'}
                  </dd>
                </div>
              </dl>
            </DrawerSection>

            <ActionFooter
              left={
                <button type="button" className="f-btn--ghost" onClick={() => setSelectedAgreementId(null)}>
                  Close
                </button>
              }
              right={
                <div className="f-flex f-items-center f-gap-2">
                  {selectedDonorHref ? (
                    <a
                      href={selectedDonorHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="f-btn--primary"
                    >
                      Open donor record
                    </a>
                  ) : null}
                  <a
                    href={`/object/recurringAgreement/${selectedAgreement.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="f-btn--secondary"
                  >
                    Open agreement
                  </a>
                </div>
              }
            />
          </>
        ) : (
          <EmptyState message="Select an agreement to review." />
        )}
      </ActionDrawer>
    </section>
  );
}
