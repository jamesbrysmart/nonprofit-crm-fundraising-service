import { useMemo, useState } from 'react';
import { GiftRecord } from '../../api';
import { useGiftAidClaimWorkspace } from '../../hooks/useGiftAidClaimWorkspace';
import { useStagingDonorHydration } from '../../hooks/useStagingDonorHydration';
import { ActionDrawer } from '../operations-shell/ActionDrawer';
import { FeedbackLane } from '../operations-shell/FeedbackLane';
import { QueuePanel } from '../operations-shell/QueuePanel';
import { SummaryBand } from '../operations-shell/SummaryBand';
import { ActionFooter } from '../ui/ActionFooter';
import { AppliedFilterChips } from '../ui/AppliedFilterChips';
import { DataQueueTable } from '../ui/DataQueueTable';
import { DrawerSection } from '../ui/DrawerSection';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { FilterChipGroup } from '../ui/FilterChipGroup';
import { InlineAlert } from '../ui/InlineAlert';
import { MetricCard } from '../ui/MetricCard';
import { RowActionCell } from '../ui/RowActionCell';

type ClaimFilter = 'all' | 'needs-review';
type GiftAidViewMode = 'current-claim' | 'needs-review';

function formatMoney(amount?: GiftRecord['amount']): string {
  if (typeof amount?.value !== 'number' || !Number.isFinite(amount.value)) {
    return '—';
  }

  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: amount.currencyCode || 'GBP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount.value);
}

function formatBatchMoney(amount?: { amountMicros?: number; currencyCode?: string }): string {
  if (typeof amount?.amountMicros !== 'number' || !Number.isFinite(amount.amountMicros)) {
    return '—';
  }

  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: amount.currencyCode || 'GBP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount.amountMicros / 1_000_000);
}

function formatGiftDate(value?: string): string {
  if (!value) {
    return '—';
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) {
    return value;
  }

  return new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(parsed);
}

function giftAidReasonLabel(reason?: string): string {
  switch (reason) {
    case 'valid_declaration_present':
      return 'Valid declaration present';
    case 'no_declaration_on_file':
      return 'No declaration on file';
    case 'donor_data_incomplete':
      return 'Donor details incomplete';
    case 'declaration_insufficient':
      return 'Declaration insufficient';
    case 'declaration_donor_mismatch':
      return 'Declaration donor mismatch';
    case 'non_individual_donor':
      return 'Non-individual donor';
    default:
      return reason
        ?.replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase()) || 'Status needs review';
  }
}

function GiftAidStatusBadge({ status }: { status?: string }): JSX.Element {
  const className =
    status === 'claimable'
      ? 'f-badge f-bg-emerald-100 f-text-emerald-800'
      : 'f-badge f-bg-amber-100 f-text-amber-800';

  return <span className={className}>{status === 'claimable' ? 'Claimable' : 'Needs review'}</span>;
}

function GiftAidClaimDrawer({
  gift,
  donorLabel,
  canRemoveFromClaim,
  removeBusy,
  onRemoveFromClaim,
  onClose,
}: {
  gift: GiftRecord | null;
  donorLabel: string;
  canRemoveFromClaim: boolean;
  removeBusy: boolean;
  onRemoveFromClaim(): void;
  onClose(): void;
}): JSX.Element {
  if (!gift) {
    return <></>;
  }

  const reasonLabel = giftAidReasonLabel(gift.giftAidReasonCode);
  const summary =
    gift.giftAidStatus === 'claimable'
      ? 'This gift is currently ready to remain in the claim.'
      : 'This gift needs review before the claim can be submitted cleanly.';
  const nextStep =
    gift.giftAidStatus === 'claimable'
      ? 'No Gift Aid follow-up is currently required for this gift.'
      : gift.giftAidReasonCode === 'donor_data_incomplete'
        ? 'Complete the donor details in Twenty, then return to this draft claim.'
        : gift.giftAidReasonCode === 'declaration_insufficient'
          ? 'Review the declaration and donor details in Twenty before returning this gift to the claim.'
          : gift.giftAidReasonCode === 'no_declaration_on_file'
            ? 'Capture or link a valid declaration before bringing this gift back into the claim.'
            : 'Review the gift and donor record in Twenty, then return to this draft claim.';

  return (
    <>
      <div className="drawer-header">
        <div className="drawer-header-actions">
          <button type="button" className="f-btn--ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      <DrawerSection>
        <div className="f-space-y-3">
          <div className="f-flex f-flex-wrap f-items-center f-gap-2">
            <GiftAidStatusBadge status={gift.giftAidStatus} />
          </div>
          <div className="f-flex f-flex-wrap f-items-center f-gap-x-4 f-gap-y-1">
            <span className="f-text-base f-font-semibold f-text-ink">{donorLabel}</span>
            <span className="f-text-sm f-text-slate-600">{formatMoney(gift.amount)}</span>
            <span className="f-text-sm f-text-slate-600">{formatGiftDate(gift.giftDate)}</span>
          </div>
          <p className="f-m-0 f-text-sm f-text-slate-600">{summary}</p>
        </div>
      </DrawerSection>

      <DrawerSection title="Why this gift is in this state">
        <div className="f-space-y-3">
          <div className="f-rounded-lg f-border f-border-slate-200 f-bg-slate-50 f-p-3">
            <p className="f-m-0 f-text-sm f-font-semibold f-text-ink">{reasonLabel}</p>
            <p className="f-mt-1 f-mb-0 f-text-sm f-text-slate-600">
              {gift.giftAidStatus === 'claimable'
                ? 'The current Gift Aid context is sufficient for this gift to remain in the draft claim.'
                : 'The current Gift Aid context is not sufficient for this gift to stay cleanly claimable.'}
            </p>
          </div>
          {gift.giftAidDeclarationId ? (
            <p className="f-m-0 f-text-sm f-text-slate-700">
              Linked declaration <code>{gift.giftAidDeclarationId}</code>
            </p>
          ) : (
            <p className="f-m-0 f-text-sm f-text-slate-700">No linked declaration is currently recorded.</p>
          )}
        </div>
      </DrawerSection>

      <DrawerSection title="What to do next">
        <p className="f-m-0 f-text-sm f-text-slate-700">{nextStep}</p>
      </DrawerSection>

      <ActionFooter
        left={
          <button type="button" className="f-btn--ghost" onClick={onClose}>
            Close
          </button>
        }
        right={
          canRemoveFromClaim ? (
            <button
              type="button"
              className="f-btn--ghost f-text-rose-700 hover:f-text-rose-800"
              onClick={onRemoveFromClaim}
              disabled={removeBusy}
            >
              {removeBusy ? 'Removing…' : 'Remove from claim'}
            </button>
          ) : undefined
        }
      />
    </>
  );
}

export function GiftAidClaimView(): JSX.Element {
  const {
    currentBatch,
    claimGifts,
    needsReviewGifts,
    loading,
    error,
    refreshing,
    submitBusy,
    submitError,
    submitNotice,
    removeBusyGiftId,
    removeError,
    removeNotice,
    refresh,
    submitCurrentClaim,
    removeGiftFromClaim,
  } = useGiftAidClaimWorkspace();
  const [viewMode, setViewMode] = useState<GiftAidViewMode>('current-claim');
  const [activeFilter, setActiveFilter] = useState<ClaimFilter>('all');
  const [selectedGift, setSelectedGift] = useState<GiftRecord | null>(null);
  const linkedDonorIds = useMemo(
    () =>
      Array.from(
        new Set(
          [...claimGifts, ...needsReviewGifts]
            .map((gift) => gift.donorId ?? gift.contactId)
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
        ),
      ),
    [claimGifts, needsReviewGifts],
  );
  const { candidates: hydratedDonors } = useStagingDonorHydration(linkedDonorIds);
  const donorById = useMemo(() => {
    const map = new Map<string, (typeof hydratedDonors)[number]>();
    hydratedDonors.forEach((donor) => {
      map.set(donor.id, donor);
    });
    return map;
  }, [hydratedDonors]);

  const filteredClaimGifts = useMemo(
    () =>
      activeFilter === 'needs-review'
        ? claimGifts.filter((gift) => gift.giftAidStatus !== 'claimable')
        : claimGifts,
    [activeFilter, claimGifts],
  );

  const appliedFilterChips =
    activeFilter === 'needs-review'
      ? [
          {
            id: 'needs-review',
            label: 'Needs review',
            onClear: () => setActiveFilter('all'),
          },
        ]
      : [];

  const hasBlockingIssues = Boolean(currentBatch?.hasBlockingIssues);
  const blockingIssueCount = currentBatch?.blockingIssueCount ?? 0;
  const giftCount = currentBatch?.giftCount ?? claimGifts.length;
  const canSubmit = Boolean(currentBatch?.id) && !hasBlockingIssues && !submitBusy;
  const isCurrentClaimView = viewMode === 'current-claim';
  const visibleGifts = isCurrentClaimView ? filteredClaimGifts : needsReviewGifts;
  const title = isCurrentClaimView ? 'Current claim' : 'Needs review';
  const description = isCurrentClaimView
    ? 'Review the current draft claim, keep blockers visible, and submit when clean.'
    : 'Review unresolved Gift Aid gifts that are not currently in the claim.';
  const emptyMessage = isCurrentClaimView
    ? activeFilter === 'needs-review'
      ? 'No gifts in the current claim currently need review.'
      : 'This draft claim does not currently contain any gifts.'
    : 'No Gift Aid gifts currently need review outside the draft claim.';
  const resolveDonorLabel = (gift: GiftRecord): string => {
    const linkedDonor = donorById.get(gift.donorId ?? gift.contactId ?? '');
    return (
      linkedDonor?.displayName ||
      gift.donorName ||
      gift.contactName ||
      gift.donorId ||
      gift.contactId ||
      'Unlinked donor'
    );
  };

  return (
    <>
      <QueuePanel>
        <SummaryBand>
          <div className="f-space-y-4">
            <div className="f-flex f-flex-col sm:f-flex-row sm:f-items-start sm:f-justify-between f-gap-3">
              <div className="f-space-y-1">
                <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                  Gift Aid workspace
                </p>
                <h2 className="f-m-0 f-text-lg f-font-semibold f-text-ink">{title}</h2>
                <p className="f-m-0 f-text-sm f-text-slate-600">{description}</p>
              </div>
              <div className="f-flex f-gap-2 f-flex-wrap">
                <button
                  type="button"
                  className={viewMode === 'current-claim' ? 'f-btn--secondary' : 'f-btn--ghost'}
                  onClick={() => setViewMode('current-claim')}
                >
                  Current claim
                </button>
                <button
                  type="button"
                  className={viewMode === 'needs-review' ? 'f-btn--secondary' : 'f-btn--ghost'}
                  onClick={() => setViewMode('needs-review')}
                >
                  Needs review
                </button>
                <button
                  type="button"
                  className="f-btn--ghost"
                  onClick={() => {
                    void refresh();
                  }}
                  disabled={loading || refreshing || submitBusy}
                >
                  {refreshing ? 'Refreshing…' : 'Refresh'}
                </button>
                {isCurrentClaimView ? (
                  <button
                    type="button"
                    className="f-btn--primary"
                    onClick={() => {
                      void submitCurrentClaim();
                    }}
                    disabled={!canSubmit}
                  >
                    {submitBusy ? 'Submitting…' : 'Submit claim'}
                  </button>
                ) : null}
              </div>
            </div>

            {isCurrentClaimView ? (
              <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
                <MetricCard
                  label="Status"
                  value={currentBatch?.id ? 'Draft' : 'No draft'}
                  hint="Current claim state"
                />
                <MetricCard label="Claimable gifts" value={giftCount} hint="Included in current draft" />
                <MetricCard
                  label="Claim value"
                  value={formatBatchMoney(currentBatch?.totalAmount)}
                  hint="Current draft total"
                />
                <MetricCard
                  label="Needs review"
                  value={blockingIssueCount}
                  tone={blockingIssueCount > 0 ? 'warning' : 'default'}
                  hint="Must be resolved before submit"
                />
              </div>
            ) : (
              <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 xl:f-grid-cols-3 f-gap-3">
                <MetricCard
                  label="Needs review"
                  value={needsReviewGifts.length}
                  tone={needsReviewGifts.length > 0 ? 'warning' : 'default'}
                  hint="Outside the current claim"
                />
                <MetricCard
                  label="Current claim blockers"
                  value={blockingIssueCount}
                  tone={blockingIssueCount > 0 ? 'warning' : 'default'}
                  hint="Still visible in the draft"
                />
                <MetricCard
                  label="Current claim gifts"
                  value={giftCount}
                  hint="Current draft membership"
                />
              </div>
            )}

            {isCurrentClaimView && currentBatch?.id ? (
              <div className="f-space-y-2">
                <FilterChipGroup
                  items={[
                    {
                      id: 'all',
                      label: 'All',
                      count: claimGifts.length,
                      active: activeFilter === 'all',
                      onClick: () => setActiveFilter('all'),
                    },
                    {
                      id: 'needs-review',
                      label: 'Needs review',
                      count: blockingIssueCount,
                      active: activeFilter === 'needs-review',
                      onClick: () => setActiveFilter('needs-review'),
                    },
                  ]}
                />
                <AppliedFilterChips items={appliedFilterChips} />
              </div>
            ) : null}
          </div>
        </SummaryBand>

        <FeedbackLane>
          {isCurrentClaimView && hasBlockingIssues ? (
            <InlineAlert
              tone="warning"
              role="status"
              message="This draft has gifts that need review before it can be submitted."
            />
          ) : null}
          {submitError ? <InlineAlert tone="error" role="alert" message={submitError} /> : null}
          {submitNotice ? <InlineAlert tone="success" role="status" message={submitNotice} /> : null}
          {removeError ? <InlineAlert tone="error" role="alert" message={removeError} /> : null}
          {removeNotice ? <InlineAlert tone="success" role="status" message={removeNotice} /> : null}
          {error ? <ErrorState message={error} /> : null}

          {loading ? (
            <EmptyState message="Loading current Gift Aid claim…" />
          ) : error ? null : isCurrentClaimView && !currentBatch?.id ? (
            <EmptyState message="No current Gift Aid claim yet. A draft claim is created when the first claimable gift becomes available." />
          ) : visibleGifts.length === 0 ? (
            <EmptyState message={emptyMessage} />
          ) : (
            <DataQueueTable>
              <thead>
                <tr>
                  <th className="f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-border-b f-border-slate-200 f-bg-slate-50/80 f-py-2.5 f-px-3">
                    Donor
                  </th>
                  <th className="f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-border-b f-border-slate-200 f-bg-slate-50/80 f-py-2.5 f-px-3">
                    Amount
                  </th>
                  <th className="f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-border-b f-border-slate-200 f-bg-slate-50/80 f-py-2.5 f-px-3">
                    Gift date
                  </th>
                  <th className="f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-border-b f-border-slate-200 f-bg-slate-50/80 f-py-2.5 f-px-3">
                    Gift Aid status
                  </th>
                  <th className="f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-border-b f-border-slate-200 f-bg-slate-50/80 f-py-2.5 f-px-3">
                    Reason
                  </th>
                  <th className="f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-border-b f-border-slate-200 f-bg-slate-50/80 f-py-2.5 f-px-3">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleGifts.map((gift) => (
                  <tr key={gift.id} className="f-transition-colors hover:f-bg-slate-50/80">
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">
                      <div className="f-flex f-flex-col">
                        <span className="f-font-medium f-text-ink">
                          {resolveDonorLabel(gift)}
                        </span>
                        <span className="f-text-xs f-text-slate-500">{gift.id}</span>
                      </div>
                    </td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">
                      {formatMoney(gift.amount)}
                    </td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">
                      {formatGiftDate(gift.giftDate)}
                    </td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">
                      <GiftAidStatusBadge status={gift.giftAidStatus} />
                    </td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">
                      {giftAidReasonLabel(gift.giftAidReasonCode)}
                    </td>
                    <RowActionCell>
                      <button
                        type="button"
                        className="f-btn--secondary"
                        onClick={() => setSelectedGift(gift)}
                      >
                        Review
                      </button>
                    </RowActionCell>
                  </tr>
                ))}
              </tbody>
            </DataQueueTable>
          )}
        </FeedbackLane>
      </QueuePanel>

      <ActionDrawer
        open={selectedGift !== null}
        onClose={() => setSelectedGift(null)}
        width="default"
        ariaLabel="Gift Aid gift review"
      >
        <GiftAidClaimDrawer
          gift={selectedGift}
          donorLabel={selectedGift ? resolveDonorLabel(selectedGift) : 'Unlinked donor'}
          canRemoveFromClaim={Boolean(selectedGift?.giftAidClaimBatchId)}
          removeBusy={selectedGift !== null && removeBusyGiftId === selectedGift.id}
          onRemoveFromClaim={() => {
            if (!selectedGift?.id) {
              return;
            }
            void removeGiftFromClaim(selectedGift.id).then((removed) => {
              if (removed) {
                setSelectedGift(null);
              }
            });
          }}
          onClose={() => setSelectedGift(null)}
        />
      </ActionDrawer>
    </>
  );
}
