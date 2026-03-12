import type { ChangeEvent, FormEvent } from 'react';

export type AppealFormState = {
  name: string;
  type: string;
  defaultFundId: string;
  startDate: string;
  endDate: string;
  goalAmountValue: string;
  goalAmountCurrency: string;
  budgetAmountValue: string;
  budgetAmountCurrency: string;
  targetSolicitedCount: string;
  description: string;
};

export const createEmptyAppealForm = (): AppealFormState => ({
  name: '',
  type: '',
  defaultFundId: '',
  startDate: '',
  endDate: '',
  goalAmountValue: '',
  goalAmountCurrency: 'GBP',
  budgetAmountValue: '',
  budgetAmountCurrency: 'GBP',
  targetSolicitedCount: '',
  description: '',
});

interface AppealFormProps {
  title?: string;
  formState: AppealFormState;
  isSubmitting: boolean;
  error: string | null;
  fundOptions?: Array<{ id: string; name?: string | null; code?: string | null }>;
  fundsLoading?: boolean;
  fundsError?: string | null;
  onChange: (changes: Partial<AppealFormState>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  idPrefix?: string;
  formId?: string;
  showHeader?: boolean;
}

export function AppealForm({
  title,
  formState,
  isSubmitting,
  error,
  fundOptions = [],
  fundsLoading,
  fundsError,
  onChange,
  onSubmit,
  idPrefix,
  formId,
  showHeader = false,
}: AppealFormProps): JSX.Element {
  const fieldPrefix = idPrefix ? `${idPrefix}-` : '';
  const handleFieldChange =
    (field: keyof AppealFormState) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      onChange({ [field]: event.target.value });
    };

  return (
    <form id={formId} className="f-space-y-5" onSubmit={onSubmit}>
      {showHeader && title ? (
        <div className="f-space-y-1">
          <h3 className="f-m-0 f-text-xl f-font-semibold f-text-ink">{title}</h3>
          <p className="f-m-0 f-text-sm f-text-slate-600">
            Set the core appeal metadata used for attribution, targets, and review.
          </p>
        </div>
      ) : null}

      <section className="drawer-section">
        <div className="drawer-section-header">
          <h4>Core details</h4>
        </div>
        <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-4">
          <div className="f-field sm:f-col-span-2">
            <label htmlFor={`${fieldPrefix}appeal-name`} className="f-field-label">
              Name
            </label>
            <input
              id={`${fieldPrefix}appeal-name`}
              type="text"
              className="f-input"
              value={formState.name}
              onChange={handleFieldChange('name')}
              required
            />
          </div>

          <div className="f-field">
            <label htmlFor={`${fieldPrefix}appeal-type`} className="f-field-label">
              Type
            </label>
            <select
              id={`${fieldPrefix}appeal-type`}
              className="f-input"
              value={formState.type}
              onChange={handleFieldChange('type')}
            >
              <option value="">Select type</option>
              <option value="email">Email</option>
              <option value="mail">Mail</option>
              <option value="social">Social</option>
              <option value="event">Event</option>
              <option value="mixed">Mixed</option>
            </select>
          </div>

          <div className="f-field">
            <label htmlFor={`${fieldPrefix}appeal-default-fund`} className="f-field-label">
              Default fund
            </label>
            <select
              id={`${fieldPrefix}appeal-default-fund`}
              className="f-input"
              value={formState.defaultFundId}
              onChange={handleFieldChange('defaultFundId')}
              disabled={isSubmitting || (fundsLoading && fundOptions.length === 0)}
            >
              <option value="">No default fund</option>
              {fundOptions.map((fund) => (
                <option key={fund.id} value={fund.id}>
                  {fund.name ?? 'Untitled fund'}
                  {fund.code ? ` (${fund.code})` : ''}
                </option>
              ))}
            </select>
            {fundsLoading ? <p className="f-m-0 f-text-xs f-text-slate-500">Loading funds…</p> : null}
            {fundsError ? <p className="f-m-0 f-text-xs f-text-rose-600">{fundsError}</p> : null}
          </div>

          <div className="f-field">
            <label htmlFor={`${fieldPrefix}appeal-start`} className="f-field-label">
              Start date
            </label>
            <input
              id={`${fieldPrefix}appeal-start`}
              type="date"
              className="f-input"
              value={formState.startDate}
              onChange={handleFieldChange('startDate')}
            />
          </div>

          <div className="f-field">
            <label htmlFor={`${fieldPrefix}appeal-end`} className="f-field-label">
              End date
            </label>
            <input
              id={`${fieldPrefix}appeal-end`}
              type="date"
              className="f-input"
              value={formState.endDate}
              onChange={handleFieldChange('endDate')}
            />
          </div>

          <div className="f-field sm:f-col-span-2">
            <label htmlFor={`${fieldPrefix}appeal-description`} className="f-field-label">
              Description
            </label>
            <textarea
              id={`${fieldPrefix}appeal-description`}
              rows={3}
              className="f-input"
              value={formState.description}
              onChange={handleFieldChange('description')}
            />
          </div>
        </div>
      </section>

      <section className="drawer-section">
        <div className="drawer-section-header">
          <h4>Targets and pacing</h4>
        </div>
        <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-4">
          <div className="f-grid f-grid-cols-[minmax(0,1fr)_110px] f-gap-3 sm:f-col-span-2">
            <div className="f-field">
              <label htmlFor={`${fieldPrefix}appeal-goal`} className="f-field-label">
                Goal amount
              </label>
              <input
                id={`${fieldPrefix}appeal-goal`}
                type="number"
                step="0.01"
                min="0"
                className="f-input"
                value={formState.goalAmountValue}
                onChange={handleFieldChange('goalAmountValue')}
                placeholder="e.g. 25000"
              />
            </div>
            <div className="f-field">
              <label htmlFor={`${fieldPrefix}appeal-goal-currency`} className="f-field-label">
                Currency
              </label>
              <input
                id={`${fieldPrefix}appeal-goal-currency`}
                type="text"
                className="f-input"
                value={formState.goalAmountCurrency}
                onChange={handleFieldChange('goalAmountCurrency')}
              />
            </div>
          </div>

          <div className="f-grid f-grid-cols-[minmax(0,1fr)_110px] f-gap-3 sm:f-col-span-2">
            <div className="f-field">
              <label htmlFor={`${fieldPrefix}appeal-budget`} className="f-field-label">
                Budget
              </label>
              <input
                id={`${fieldPrefix}appeal-budget`}
                type="number"
                step="0.01"
                min="0"
                className="f-input"
                value={formState.budgetAmountValue}
                onChange={handleFieldChange('budgetAmountValue')}
                placeholder="e.g. 4500"
              />
            </div>
            <div className="f-field">
              <label htmlFor={`${fieldPrefix}appeal-budget-currency`} className="f-field-label">
                Currency
              </label>
              <input
                id={`${fieldPrefix}appeal-budget-currency`}
                type="text"
                className="f-input"
                value={formState.budgetAmountCurrency}
                onChange={handleFieldChange('budgetAmountCurrency')}
              />
            </div>
          </div>

          <div className="f-field sm:f-col-span-2">
            <label htmlFor={`${fieldPrefix}appeal-target`} className="f-field-label">
              Target solicited count
            </label>
            <input
              id={`${fieldPrefix}appeal-target`}
              type="number"
              min="0"
              className="f-input"
              value={formState.targetSolicitedCount}
              onChange={handleFieldChange('targetSolicitedCount')}
              placeholder="e.g. 5000"
            />
          </div>
        </div>
      </section>

      {error ? <div className="f-alert f-alert--error">{error}</div> : null}
    </form>
  );
}
