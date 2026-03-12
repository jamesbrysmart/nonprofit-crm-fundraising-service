import type { ChangeEvent } from 'react';
import { useMemo, useState } from 'react';
import { GiftStagingDetailResponse } from '../../api';
import { EditFormState } from '../../hooks/useGiftStagingDrawerController';
import { GiftIntentOption } from '../../types/giftIntent';
import { GiftDetailsForm } from '../common/GiftDetailsForm';

type GiftStagingRecord = NonNullable<GiftStagingDetailResponse['data']['giftStaging']>;

interface DrawerDetailsSectionProps {
  detail: GiftStagingRecord;
  editForm: EditFormState;
  onFieldChange(field: keyof EditFormState): (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => void;
  onInKindToggle(event: ChangeEvent<HTMLInputElement>): void;
  appealsLoading: boolean;
  appealError: string | null;
  appealOptions: Array<{ id: string; name?: string | null }>;
  fundsLoading: boolean;
  fundError: string | null;
  fundOptions: Array<{ id: string; name?: string | null; code?: string | null }>;
  actionBusy: 'mark-ready' | 'process' | 'update' | null;
  loading: boolean;
  intentOptions: Array<{ value: GiftIntentOption; label: string }>;
}

function formatAmount(value: string, currencyCode: string): string {
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) {
    return '—';
  }
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: currencyCode || 'GBP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(parsed);
}

export function DrawerDetailsSection({
  detail,
  editForm,
  onFieldChange,
  onInKindToggle,
  appealsLoading,
  appealError,
  appealOptions,
  fundsLoading,
  fundError,
  fundOptions,
  actionBusy,
  loading,
  intentOptions,
}: DrawerDetailsSectionProps): JSX.Element {
  const [isEditing, setIsEditing] = useState(false);

  const handleDetailsChange = (field: string, value: string | boolean): void => {
    if (field === 'isInKind') {
      const synthetic = {
        target: { checked: Boolean(value) },
      } as unknown as ChangeEvent<HTMLInputElement>;
      onInKindToggle(synthetic);
      return;
    }
    const mappedField =
      field === 'amount'
        ? 'amountMajor'
        : field === 'currency'
          ? 'currencyCode'
          : field === 'date'
            ? 'giftDate'
            : field;
    const synthetic = {
      target: { value },
    } as unknown as ChangeEvent<HTMLInputElement>;
    onFieldChange(mappedField as keyof EditFormState)(synthetic);
  };

  const fundLabel = useMemo(() => {
    const match = fundOptions.find((option) => option.id === (editForm.fundId || detail.fundId));
    if (!match) {
      return editForm.fundId || detail.fundId || 'None';
    }
    return `${match.name ?? 'Untitled fund'}${match.code ? ` (${match.code})` : ''}`;
  }, [detail.fundId, editForm.fundId, fundOptions]);

  const appealLabel = useMemo(() => {
    const match = appealOptions.find(
      (option) => option.id === (editForm.appealId || detail.appealId),
    );
    if (!match) {
      return editForm.appealId || detail.appealId || 'None';
    }
    return match.name ?? 'Untitled appeal';
  }, [appealOptions, detail.appealId, editForm.appealId]);

  return (
    <section className="drawer-section">
      <div className="drawer-section-header">
        <h4>Details</h4>
        <button
          type="button"
          className="f-btn--ghost"
          onClick={() => setIsEditing((prev) => !prev)}
          disabled={loading || actionBusy === 'update'}
        >
          {isEditing ? 'Done' : 'Edit details'}
        </button>
      </div>

      {!isEditing ? (
        <dl className="drawer-meta drawer-meta--single">
          <div>
            <dt>Amount</dt>
            <dd>{formatAmount(editForm.amountMajor, editForm.currencyCode || 'GBP')}</dd>
          </div>
          <div>
            <dt>Gift date</dt>
            <dd>{editForm.giftDate || '—'}</dd>
          </div>
          <div>
            <dt>Fund</dt>
            <dd>{fundLabel}</dd>
          </div>
          <div>
            <dt>Appeal</dt>
            <dd>{appealLabel}</dd>
          </div>
        </dl>
      ) : (
        <div className="f-space-y-4">
          <GiftDetailsForm
            values={{
              amount: editForm.amountMajor,
              currency: editForm.currencyCode,
              date: editForm.giftDate,
              fundId: editForm.fundId,
              appealId: editForm.appealId,
              opportunityId: editForm.opportunityId,
              giftIntent: editForm.giftIntent,
              notes: editForm.notes,
              isInKind: editForm.isInKind,
              inKindDescription: editForm.inKindDescription,
              estimatedValue: editForm.estimatedValue,
            }}
            onChange={(field, value) => handleDetailsChange(field as string, value)}
            fundOptions={fundOptions}
            fundsLoading={fundsLoading}
            fundsError={fundError}
            appealOptions={appealOptions}
            appealsLoading={appealsLoading}
            appealsError={appealError}
            intentOptions={intentOptions}
            disabled={actionBusy === 'update' || loading}
            showFund
            showOpportunity={false}
            showIntent={false}
            showNotes={false}
            showInKind={false}
          />

          <details className="f-rounded-lg f-border f-border-slate-200 f-bg-white f-p-4">
            <summary className="f-text-sm f-font-semibold f-text-ink f-cursor-pointer">
              More fields
            </summary>
            <div className="f-mt-4 f-space-y-4">
              <div className="f-field">
                <label className="f-field-label">Opportunity (optional)</label>
                <input
                  type="text"
                  className="f-input"
                  value={editForm.opportunityId ?? ''}
                  onChange={onFieldChange('opportunityId')}
                  disabled={actionBusy === 'update' || loading}
                />
              </div>
              <div className="f-field">
                <label className="f-field-label">Gift intent</label>
                <select
                  className="f-input"
                  value={editForm.giftIntent ?? ''}
                  onChange={onFieldChange('giftIntent')}
                  disabled={actionBusy === 'update' || loading}
                >
                  {intentOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="f-field">
                <label className="f-field-label">Notes</label>
                <textarea
                  rows={3}
                  className="f-input"
                  value={editForm.notes ?? ''}
                  onChange={onFieldChange('notes')}
                  disabled={actionBusy === 'update' || loading}
                />
              </div>
              <div className="f-field f-flex f-items-center f-gap-2">
                <input
                  type="checkbox"
                  id="inKindToggleDrawer"
                  checked={Boolean(editForm.isInKind)}
                  onChange={onInKindToggle}
                  disabled={actionBusy === 'update' || loading}
                />
                <label htmlFor="inKindToggleDrawer" className="f-field-label f-m-0">
                  Includes in-kind component
                </label>
              </div>
              {editForm.isInKind ? (
                <>
                  <div className="f-field">
                    <label className="f-field-label">In-kind description</label>
                    <textarea
                      rows={3}
                      className="f-input"
                      value={editForm.inKindDescription ?? ''}
                      onChange={onFieldChange('inKindDescription')}
                      disabled={actionBusy === 'update' || loading}
                    />
                  </div>
                  <div className="f-field">
                    <label className="f-field-label">Estimated value</label>
                    <input
                      type="number"
                      step="0.01"
                      className="f-input"
                      value={editForm.estimatedValue ?? ''}
                      onChange={onFieldChange('estimatedValue')}
                      disabled={actionBusy === 'update' || loading}
                    />
                  </div>
                </>
              ) : null}
            </div>
          </details>
        </div>
      )}

      {detail.recurringAgreementId ? (
        <div className="f-mt-4 f-rounded-lg f-border f-border-slate-200 f-bg-slate-50 f-p-3">
          <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
            Recurring
          </p>
          <p className="f-mt-1 f-mb-0 f-text-sm f-text-slate-700">
            Agreement <code>{detail.recurringAgreementId}</code>
            {detail.expectedAt ? ` · Expected ${detail.expectedAt}` : ''}
          </p>
        </div>
      ) : null}
    </section>
  );
}
