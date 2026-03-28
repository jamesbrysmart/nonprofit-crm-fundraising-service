import type { Meta, StoryObj } from '@storybook/react';
import { useMemo, useState } from 'react';
import { ActionDrawer } from '../components/operations-shell/ActionDrawer';
import { FeedbackLane } from '../components/operations-shell/FeedbackLane';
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
import { RowActionCell } from '../components/ui/RowActionCell';

type ViewMode = 'current-claim' | 'needs-review';
type DrawerGiftState = 'claimable' | 'missing-address' | 'declaration-insufficient';
type GiftAidStatus = 'claimable' | 'needs_review';

type StoryArgs = {
  view: ViewMode;
  hasDraft: boolean;
  showDrawer: boolean;
  drawerGiftState: DrawerGiftState;
  claimGiftCount: number;
  blockingIssueCount: number;
  reviewGiftCount: number;
};

type ClaimGift = {
  id: string;
  donor: string;
  amount: string;
  giftDate: string;
  status: GiftAidStatus;
  reason: string;
  inClaim: boolean;
};

const meta: Meta<StoryArgs> = {
  title: 'Workflows/Gift Aid Claim Review',
  parameters: {
    layout: 'padded',
  },
  args: {
    view: 'current-claim',
    hasDraft: true,
    showDrawer: true,
    drawerGiftState: 'missing-address',
    claimGiftCount: 18,
    blockingIssueCount: 3,
    reviewGiftCount: 7,
  },
  argTypes: {
    view: {
      control: 'inline-radio',
      options: ['current-claim', 'needs-review'],
    },
    hasDraft: { control: 'boolean' },
    showDrawer: { control: 'boolean' },
    drawerGiftState: {
      control: 'inline-radio',
      options: ['claimable', 'missing-address', 'declaration-insufficient'],
    },
    claimGiftCount: { control: { type: 'number', min: 0, step: 1 } },
    blockingIssueCount: { control: { type: 'number', min: 0, step: 1 } },
    reviewGiftCount: { control: { type: 'number', min: 0, step: 1 } },
  },
};

export default meta;

type Story = StoryObj<StoryArgs>;

function clampCount(value: number): number {
  return Math.max(0, Math.floor(value));
}

function buildClaimGifts(claimGiftCount: number, blockingIssueCount: number): ClaimGift[] {
  const total = clampCount(claimGiftCount);
  const blocking = Math.min(total, clampCount(blockingIssueCount));

  return Array.from({ length: total }, (_, index) => {
    const isBlocked = index < blocking;
    return {
      id: `gift_${String(index + 1).padStart(3, '0')}`,
      donor: `Donor ${String(index + 1).padStart(2, '0')}`,
      amount: `£${(85 + index * 17).toFixed(2)}`,
      giftDate: `2026-03-${String((index % 21) + 1).padStart(2, '0')}`,
      status: isBlocked ? 'needs_review' : 'claimable',
      reason: isBlocked
        ? index % 2 === 0
          ? 'Address incomplete'
          : 'Declaration insufficient'
        : 'Valid declaration present',
      inClaim: true,
    };
  });
}

function buildNeedsReviewGifts(reviewGiftCount: number): ClaimGift[] {
  const total = clampCount(reviewGiftCount);

  return Array.from({ length: total }, (_, index) => ({
    id: `review_${String(index + 1).padStart(3, '0')}`,
    donor: `Supporter ${String(index + 1).padStart(2, '0')}`,
    amount: `£${(64 + index * 13).toFixed(2)}`,
    giftDate: `2026-02-${String((index % 21) + 1).padStart(2, '0')}`,
    status: 'needs_review',
    reason: index % 2 === 0 ? 'No declaration on file' : 'Address incomplete',
    inClaim: false,
  }));
}

function GiftAidStatusBadge({ status }: { status: GiftAidStatus }): JSX.Element {
  const className =
    status === 'claimable'
      ? 'f-badge f-bg-emerald-100 f-text-emerald-800'
      : 'f-badge f-bg-amber-100 f-text-amber-800';

  return <span className={className}>{status === 'claimable' ? 'Claimable' : 'Needs review'}</span>;
}

function GiftAidDrawerContent({
  state,
  inClaim,
  onClose,
}: {
  state: DrawerGiftState;
  inClaim: boolean;
  onClose(): void;
}): JSX.Element {
  const config =
    state === 'claimable'
      ? {
          donor: 'Alex Example',
          amount: '£125.00',
          giftDate: '14 Mar 2026',
          status: 'Claimable',
          badgeClass: 'f-badge f-bg-emerald-100 f-text-emerald-800',
          summary: 'This gift is ready to remain in the current claim.',
          explanation:
            'A usable declaration applies to this gift and the donor identity and address are sufficient.',
          nextStep: 'No further Gift Aid work is required before submission.',
          declarationStatus: 'Active declaration',
          declarationMeta: 'Declared 03 Feb 2025 · Covers past and future donations',
        }
      : state === 'missing-address'
        ? {
            donor: 'Jamie Example',
            amount: '£89.00',
            giftDate: '09 Mar 2026',
            status: 'Needs review',
            badgeClass: 'f-badge f-bg-amber-100 f-text-amber-800',
            summary: 'This gift cannot stay cleanly claimable until the donor address is complete.',
            explanation:
              'Gift Aid was requested, but the donor record is missing a sufficient home address for claimability.',
            nextStep: 'Complete the donor address in Twenty, then re-check this gift.',
            declarationStatus: 'Declaration captured',
            declarationMeta: 'Declared 09 Mar 2026 · Covers this donation',
          }
        : {
            donor: 'Morgan Example',
            amount: '£142.00',
            giftDate: '11 Mar 2026',
            status: 'Needs review',
            badgeClass: 'f-badge f-bg-amber-100 f-text-amber-800',
            summary: 'A declaration exists, but it is still insufficient for claimability.',
            explanation:
              'The declaration record was created, but required donor details are still incomplete so it cannot support a claim yet.',
            nextStep: 'Review the donor and declaration details in Twenty before returning this gift to the claim.',
            declarationStatus: 'Insufficient declaration',
            declarationMeta: 'Declared 11 Mar 2026 · Awaiting complete donor details',
          };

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
            <span className={config.badgeClass}>{config.status}</span>
          </div>
          <div className="f-flex f-flex-wrap f-items-center f-gap-x-4 f-gap-y-1">
            <span className="f-text-base f-font-semibold f-text-ink">{config.donor}</span>
            <span className="f-text-sm f-text-slate-600">{config.amount}</span>
            <span className="f-text-sm f-text-slate-600">{config.giftDate}</span>
          </div>
          <p className="f-m-0 f-text-sm f-text-slate-600">{config.summary}</p>
        </div>
      </DrawerSection>

      <DrawerSection title="Why this gift is in this state">
        <div className="f-space-y-3">
          <div>
            <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
              Gift Aid assessment
            </p>
            <p className="f-mt-1 f-mb-0 f-text-sm f-text-slate-700">{config.explanation}</p>
          </div>
          <div className="f-rounded-lg f-border f-border-slate-200 f-bg-slate-50 f-p-3">
            <p className="f-m-0 f-text-sm f-font-semibold f-text-ink">{config.declarationStatus}</p>
            <p className="f-mt-1 f-mb-0 f-text-sm f-text-slate-600">{config.declarationMeta}</p>
          </div>
        </div>
      </DrawerSection>

      <DrawerSection title="What to do next">
        <p className="f-m-0 f-text-sm f-text-slate-700">{config.nextStep}</p>
        <div className="f-mt-3 f-flex f-flex-wrap f-gap-2">
          <button type="button" className="f-btn--secondary">
            Open in Twenty
          </button>
        </div>
      </DrawerSection>

      <ActionFooter
        left={<button type="button" className="f-btn--ghost" onClick={onClose}>Close</button>}
        right={
          inClaim ? (
            <button
              type="button"
              className="f-btn--ghost f-text-rose-700 hover:f-text-rose-800"
            >
              Remove from claim
            </button>
          ) : undefined
        }
      />
    </>
  );
}

function GiftAidClaimWorkflow(args: StoryArgs): JSX.Element {
  const [currentView, setCurrentView] = useState<ViewMode>(args.view);
  const [activeClaimFilter, setActiveClaimFilter] = useState<'all' | 'needs-review'>('all');
  const [drawerOpen, setDrawerOpen] = useState(args.showDrawer);

  const claimGiftCount = clampCount(args.claimGiftCount);
  const blockingIssueCount = Math.min(claimGiftCount, clampCount(args.blockingIssueCount));
  const reviewGiftCount = clampCount(args.reviewGiftCount);

  const claimGifts = useMemo(
    () => buildClaimGifts(claimGiftCount, blockingIssueCount),
    [claimGiftCount, blockingIssueCount],
  );
  const needsReviewGifts = useMemo(
    () => buildNeedsReviewGifts(reviewGiftCount),
    [reviewGiftCount],
  );

  const visibleClaimGifts =
    activeClaimFilter === 'needs-review'
      ? claimGifts.filter((gift) => gift.status === 'needs_review')
      : claimGifts;

  const claimValue = claimGifts.reduce((sum, gift) => {
    const numericAmount = Number.parseFloat(gift.amount.replace('£', ''));
    return Number.isFinite(numericAmount) ? sum + numericAmount : sum;
  }, 0);

  const appliedClaimChips =
    activeClaimFilter === 'needs-review'
      ? [
          {
            id: 'claim-filter',
            label: 'Needs review',
            onClear: () => setActiveClaimFilter('all'),
          },
        ]
      : [];

  const selectedGiftInClaim = currentView === 'current-claim';
  const title = currentView === 'current-claim' ? 'Current claim' : 'Needs review';
  const subtitle =
    currentView === 'current-claim'
      ? 'Review the current draft claim, keep blockers visible, and submit when clean.'
      : 'Review unresolved Gift Aid gifts that are not currently in the draft claim.';

  const showClaimEmpty = currentView === 'current-claim' && !args.hasDraft;
  const showReviewEmpty = currentView === 'needs-review' && needsReviewGifts.length === 0;

  return (
    <div className="f-min-h-[820px] f-bg-canvas f-p-4">
      <QueuePanel className="f-max-w-7xl">
        <SummaryBand>
          <div className="f-space-y-4">
            <div className="f-flex f-flex-col sm:f-flex-row sm:f-items-start sm:f-justify-between f-gap-3">
              <div className="f-space-y-1">
                <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                  Gift Aid workspace
                </p>
                <h2 className="f-m-0 f-text-lg f-font-semibold f-text-ink">{title}</h2>
                <p className="f-m-0 f-text-sm f-text-slate-600">{subtitle}</p>
              </div>

              <div className="f-flex f-gap-2 f-flex-wrap">
                <button
                  type="button"
                  className={currentView === 'current-claim' ? 'f-btn--secondary' : 'f-btn--ghost'}
                  onClick={() => setCurrentView('current-claim')}
                >
                  Current claim
                </button>
                <button
                  type="button"
                  className={currentView === 'needs-review' ? 'f-btn--secondary' : 'f-btn--ghost'}
                  onClick={() => setCurrentView('needs-review')}
                >
                  Needs review
                </button>
                {currentView === 'current-claim' ? (
                  <button
                    type="button"
                    className="f-btn--primary"
                    disabled={!args.hasDraft || blockingIssueCount > 0}
                  >
                    Submit claim
                  </button>
                ) : null}
              </div>
            </div>

            {currentView === 'current-claim' ? (
              <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
                <MetricCard label="Status" value={args.hasDraft ? 'Draft' : 'No draft'} hint="Current claim state" />
                <MetricCard
                  label="Claimable gifts"
                  value={claimGiftCount}
                  hint="Included in current draft"
                />
                <MetricCard
                  label="Claim value"
                  value={`£${claimValue.toFixed(2)}`}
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
                <MetricCard label="Current claim blockers" value={blockingIssueCount} hint="Visible in the draft" />
                <MetricCard label="Current claim gifts" value={claimGiftCount} hint="Draft batch membership" />
              </div>
            )}

            {currentView === 'current-claim' && blockingIssueCount > 0 ? (
              <InlineAlert
                tone="warning"
                role="status"
                message="This draft has gifts that need review before it can be submitted."
              />
            ) : null}

            {currentView === 'current-claim' && args.hasDraft ? (
              <div className="f-space-y-2">
                <FilterChipGroup
                  items={[
                    {
                      id: 'all',
                      label: 'All',
                      count: claimGiftCount,
                      active: activeClaimFilter === 'all',
                      onClick: () => setActiveClaimFilter('all'),
                    },
                    {
                      id: 'needs-review',
                      label: 'Needs review',
                      count: blockingIssueCount,
                      active: activeClaimFilter === 'needs-review',
                      onClick: () => setActiveClaimFilter('needs-review'),
                    },
                  ]}
                />
                <AppliedFilterChips items={appliedClaimChips} />
              </div>
            ) : null}
          </div>
        </SummaryBand>

        <FeedbackLane>
          {showClaimEmpty ? (
            <EmptyState message="No current Gift Aid claim yet. A draft claim is created when the first claimable gift becomes available." />
          ) : showReviewEmpty ? (
            <EmptyState message="No Gift Aid gifts currently need review." />
          ) : currentView === 'current-claim' ? (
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
                {visibleClaimGifts.map((gift) => (
                  <tr key={gift.id} className="f-transition-colors hover:f-bg-slate-50/80">
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">
                      <div className="f-flex f-flex-col">
                        <span className="f-font-medium f-text-ink">{gift.donor}</span>
                        <span className="f-text-xs f-text-slate-500">{gift.id}</span>
                      </div>
                    </td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">{gift.amount}</td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">{gift.giftDate}</td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">
                      <GiftAidStatusBadge status={gift.status} />
                    </td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">{gift.reason}</td>
                    <RowActionCell>
                      <button type="button" className="f-btn--secondary" onClick={() => setDrawerOpen(true)}>
                        Review
                      </button>
                    </RowActionCell>
                  </tr>
                ))}
              </tbody>
            </DataQueueTable>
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
                    Reason
                  </th>
                  <th className="f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-border-b f-border-slate-200 f-bg-slate-50/80 f-py-2.5 f-px-3">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {needsReviewGifts.map((gift) => (
                  <tr key={gift.id} className="f-transition-colors hover:f-bg-slate-50/80">
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">
                      <div className="f-flex f-flex-col">
                        <span className="f-font-medium f-text-ink">{gift.donor}</span>
                        <span className="f-text-xs f-text-slate-500">{gift.id}</span>
                      </div>
                    </td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">{gift.amount}</td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">{gift.giftDate}</td>
                    <td className="f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800">{gift.reason}</td>
                    <RowActionCell>
                      <button type="button" className="f-btn--secondary" onClick={() => setDrawerOpen(true)}>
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
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width="default"
        ariaLabel="Gift Aid gift review"
      >
        <GiftAidDrawerContent
          state={args.drawerGiftState}
          inClaim={selectedGiftInClaim}
          onClose={() => setDrawerOpen(false)}
        />
      </ActionDrawer>
    </div>
  );
}

export const ComposedWorkflow: Story = {
  render: (args) => <GiftAidClaimWorkflow {...args} />,
};

export const NoCurrentDraft: Story = {
  args: {
    view: 'current-claim',
    hasDraft: false,
    showDrawer: false,
    drawerGiftState: 'missing-address',
    claimGiftCount: 0,
    blockingIssueCount: 0,
    reviewGiftCount: 4,
  },
  render: (args) => <GiftAidClaimWorkflow {...args} />,
};

export const NeedsReviewView: Story = {
  args: {
    view: 'needs-review',
    hasDraft: true,
    showDrawer: true,
    drawerGiftState: 'declaration-insufficient',
    claimGiftCount: 14,
    blockingIssueCount: 2,
    reviewGiftCount: 6,
  },
  render: (args) => <GiftAidClaimWorkflow {...args} />,
};

export const CleanDraftReadyToSubmit: Story = {
  args: {
    view: 'current-claim',
    hasDraft: true,
    showDrawer: true,
    drawerGiftState: 'claimable',
    claimGiftCount: 12,
    blockingIssueCount: 0,
    reviewGiftCount: 0,
  },
  render: (args) => <GiftAidClaimWorkflow {...args} />,
};
