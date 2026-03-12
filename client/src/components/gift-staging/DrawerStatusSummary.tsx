import { GiftStagingDetailResponse } from '../../api';
import { DrawerSection } from '../ui/DrawerSection';
import { InlineAlert } from '../ui/InlineAlert';

type GiftStagingRecord = NonNullable<GiftStagingDetailResponse['data']['giftStaging']>;

interface DrawerStatusSummaryProps {
  detail: GiftStagingRecord;
  statusLabel: string;
  statusTone: 'ready' | 'attention' | 'failed' | 'review';
  donorDisplayName: string;
  amountDisplay: string;
  giftDateDisplay: string;
  reviewSummary?: string | null;
  actionError: string | null;
  actionNotice: string | null;
}

export function DrawerStatusSummary({
  detail,
  statusLabel,
  statusTone,
  donorDisplayName,
  amountDisplay,
  giftDateDisplay,
  reviewSummary,
  actionError,
  actionNotice,
}: DrawerStatusSummaryProps): JSX.Element {
  const badgeClass =
    statusTone === 'failed'
      ? 'f-bg-rose-100 f-text-rose-800'
      : statusTone === 'attention'
        ? 'f-bg-amber-100 f-text-amber-800'
        : statusTone === 'ready'
          ? 'f-bg-emerald-100 f-text-emerald-800'
          : 'f-bg-slate-100 f-text-slate-700';

  return (
    <DrawerSection>
      <div className="f-space-y-3">
        <div className="f-flex f-flex-wrap f-items-center f-gap-2">
          <span className={`f-badge ${badgeClass}`}>{statusLabel}</span>
        </div>

        <div className="f-flex f-flex-wrap f-items-center f-gap-x-4 f-gap-y-1">
          <span className="f-text-base f-font-semibold f-text-ink">{donorDisplayName}</span>
          <span className="f-text-sm f-text-slate-600">{amountDisplay}</span>
          <span className="f-text-sm f-text-slate-600">{giftDateDisplay}</span>
        </div>

        {reviewSummary ? <p className="f-m-0 f-text-sm f-text-slate-600">{reviewSummary}</p> : null}
      </div>
      {actionError ? (
        <InlineAlert tone="error" className="f-mt-3" role="alert" message={actionError} />
      ) : null}
      {actionNotice ? (
        <InlineAlert tone="info" className="f-mt-2" role="status" message={actionNotice} />
      ) : null}
    </DrawerSection>
  );
}
