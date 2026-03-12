import type { ChangeEvent } from 'react';
import { useState } from 'react';
import { GiftStagingDetailResponse } from '../../api';
import { EditFormState } from '../../hooks/useGiftStagingDrawerController';
import { DonorDisplay } from '../../types/donor';
import { ClassifiedDuplicate as DisplayDuplicate } from '../manual-entry/DonorSelectionPanel';
import {
  duplicateTierBadgeClass,
  duplicateTierLabel,
  formatMatchDate,
} from '../manual-entry/duplicateHelpers';

type GiftStagingRecord = NonNullable<GiftStagingDetailResponse['data']['giftStaging']>;

interface DrawerReviewSectionProps {
  detail: GiftStagingRecord;
  editForm: EditFormState;
  onFieldChange(field: keyof EditFormState): (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => void;
  actionBusy: 'mark-ready' | 'process' | 'update' | null;
  loading: boolean;
  donorMatchLabel: string;
  donorPanelExpanded: boolean;
  onToggleDonorPanel(): void;
  donorPanel?: {
    selectedDonor?: DonorDisplay;
    classifiedDuplicates: DisplayDuplicate[];
    selectedDuplicateId: string | null;
    onSelectDuplicate(id: string): void;
    onOpenSearch?(): void;
    onChangeDonor?(): void;
    potentialDuplicateMessage?: string | null;
    duplicateLookupError?: string | null;
    disableActions?: boolean;
  };
}

export function DrawerReviewSection({
  detail,
  editForm,
  onFieldChange,
  actionBusy,
  loading,
  donorMatchLabel,
  donorPanelExpanded,
  onToggleDonorPanel,
  donorPanel,
}: DrawerReviewSectionProps): JSX.Element {
  const [showDonorFields, setShowDonorFields] = useState(false);
  const donorName = `${editForm.donorFirstName} ${editForm.donorLastName}`.trim();
  const donorEmail = editForm.donorEmail.trim();
  const donorCandidateCount = donorPanel?.classifiedDuplicates.length ?? 0;
  const donorState = donorPanel?.selectedDonor
    ? {
        label: 'Donor linked',
        className: 'f-badge f-bg-emerald-100 f-text-emerald-800',
      }
    : donorCandidateCount > 0
      ? {
          label: 'Review matches',
          className: 'f-badge f-bg-amber-100 f-text-amber-800',
        }
      : {
          label: 'No donor linked',
          className: 'f-badge f-bg-slate-200 f-text-slate-700',
        };

  return (
    <section className="drawer-section">
      <div className="f-space-y-3">
        <div className="f-space-y-2">
          <div className="f-flex f-items-start f-justify-between f-gap-3">
            <div className="f-min-w-0">
              <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                Staged record
              </p>
              <p className="f-mt-1 f-mb-0 f-text-base f-font-semibold f-text-ink">
                {donorName.length > 0 ? donorName : 'Unnamed donor'}
              </p>
              <p className="f-mt-0.5 f-mb-0 f-text-sm f-text-slate-600">
                {donorEmail.length > 0 ? donorEmail : 'No email captured'}
              </p>
            </div>
            <span className={donorState.className}>{donorState.label}</span>
          </div>

          <div className="f-flex f-flex-wrap f-gap-2">
            <button
              type="button"
              className="f-btn--secondary"
              onClick={donorPanel?.onOpenSearch ?? (() => {})}
              disabled={loading || actionBusy === 'update'}
            >
              Search donors
            </button>
            {(donorPanel?.selectedDonor || (donorPanel?.classifiedDuplicates.length ?? 0) > 0) ? (
              <button
                type="button"
                className="f-btn--ghost"
                onClick={onToggleDonorPanel}
                disabled={loading || actionBusy === 'update'}
              >
                {donorPanelExpanded ? 'Hide candidates' : donorPanel?.selectedDonor ? 'Review candidates' : 'Show candidates'}
              </button>
            ) : null}
            <button
              type="button"
              className="f-btn--ghost"
              onClick={() => setShowDonorFields((prev) => !prev)}
              disabled={loading || actionBusy === 'update'}
            >
              {showDonorFields ? 'Hide staged details' : 'Edit staged details'}
            </button>
          </div>

          {showDonorFields ? (
            <div className="f-space-y-3">
              <div className="f-field">
                <label className="f-field-label">First name</label>
                <input
                  type="text"
                  className="f-input"
                  value={editForm.donorFirstName}
                  onChange={onFieldChange('donorFirstName')}
                  disabled={loading || actionBusy === 'update'}
                />
              </div>
              <div className="f-field">
                <label className="f-field-label">Last name</label>
                <input
                  type="text"
                  className="f-input"
                  value={editForm.donorLastName}
                  onChange={onFieldChange('donorLastName')}
                  disabled={loading || actionBusy === 'update'}
                />
              </div>
              <div className="f-field">
                <label className="f-field-label">Email (optional)</label>
                <input
                  type="email"
                  className="f-input"
                  value={editForm.donorEmail}
                  onChange={onFieldChange('donorEmail')}
                  disabled={loading || actionBusy === 'update'}
                />
              </div>
            </div>
          ) : null}
        </div>

        {donorPanel?.selectedDonor ? (
          <div className="f-rounded-lg f-border f-border-slate-200 f-bg-slate-50 f-p-3">
            <div className="f-flex f-items-start f-justify-between f-gap-3">
              <div className="f-min-w-0">
                <p className="f-m-0 f-text-sm f-font-semibold f-text-ink">
                  {donorPanel.selectedDonor.displayName}
                </p>
                <p className="f-mt-0.5 f-mb-0 f-text-sm f-text-slate-600">
                  {donorPanel.selectedDonor.email ?? 'No email on donor'}
                </p>
                <p className="f-mt-1 f-mb-0 f-text-xs f-text-slate-500">
                  Donor ID <code>{donorPanel.selectedDonor.id}</code>
                </p>
              </div>
              <button
                type="button"
                className="f-btn--ghost"
                onClick={donorPanel.onChangeDonor ?? (() => {})}
                disabled={donorPanel.disableActions ?? false}
              >
                Change
              </button>
            </div>
          </div>
        ) : null}

        {donorPanel && donorPanelExpanded && donorPanel.classifiedDuplicates.length > 0 ? (
          <div className="f-space-y-2">
            <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
              Possible matches
            </p>
            {donorPanel.classifiedDuplicates.map(({ match, tier }) => {
              if (!match?.id) {
                return null;
              }
              const isSelected = donorPanel.selectedDuplicateId === match.id;
              return (
                <div
                  key={match.id}
                  className={`f-flex f-items-start f-justify-between f-gap-3 f-rounded-lg f-border f-p-3 ${
                    isSelected ? 'f-border-slate-300 f-bg-slate-50' : 'f-border-slate-200 f-bg-white'
                  }`}
                >
                  <div className="f-min-w-0">
                    <div className="f-flex f-flex-wrap f-items-center f-gap-2">
                      <p className="f-m-0 f-text-sm f-font-semibold f-text-ink">
                        {match.displayName}
                      </p>
                      <span className={duplicateTierBadgeClass(tier)}>
                        {duplicateTierLabel(tier)}
                      </span>
                    </div>
                    <p className="f-mt-0.5 f-mb-0 f-text-sm f-text-slate-600">
                      {match.email ?? 'No email on donor'}
                    </p>
                    <p className="f-mt-1 f-mb-0 f-text-xs f-text-slate-500">
                      Donor ID <code>{match.id}</code>
                      {match.updatedAt || match.createdAt
                        ? ` · Updated ${formatMatchDate(match.updatedAt ?? match.createdAt)}`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={isSelected ? 'f-btn--secondary' : 'f-btn--ghost'}
                    onClick={() => donorPanel.onSelectDuplicate(match.id)}
                    disabled={donorPanel.disableActions ?? false}
                  >
                    {isSelected ? 'Selected' : 'Use donor'}
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}

        {!donorPanel?.selectedDonor && donorCandidateCount === 0 ? (
          <p className="f-m-0 f-text-sm f-text-slate-600">No donor linked.</p>
        ) : null}

        {donorPanel?.duplicateLookupError ? (
          <p className="f-m-0 f-text-sm f-text-danger">{donorPanel.duplicateLookupError}</p>
        ) : null}

        {donorPanel?.potentialDuplicateMessage && donorCandidateCount > 0 ? (
          <p className="f-m-0 f-text-xs f-text-slate-500">{donorPanel.potentialDuplicateMessage}</p>
        ) : null}
      </div>
    </section>
  );
}
