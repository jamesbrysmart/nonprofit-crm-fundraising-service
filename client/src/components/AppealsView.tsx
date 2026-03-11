import { useEffect, useMemo, useState } from 'react';
import {
  AppealCreateRequest,
  AppealRecord,
  MoneyInput,
  SolicitationSnapshotRecord,
  createAppeal,
  createSolicitationSnapshot,
  fetchSolicitationSnapshots,
  updateAppeal,
} from '../api';
import {
  APPEAL_SORT_OPTIONS,
  AppealSort,
  useAppealsBrowser,
} from '../hooks/useAppealsBrowser';
import { useAppealSnapshots } from '../hooks/useAppealSnapshots';
import { useFundOptions } from '../hooks/useFundOptions';
import { ActionDrawer } from './operations-shell/ActionDrawer';
import { SummaryBand } from './operations-shell/SummaryBand';
import {
  AppealForm,
  createEmptyAppealForm,
  type AppealFormState,
} from './AppealForm';
import { ActionFooter } from './ui/ActionFooter';
import { AppliedFilterChips } from './ui/AppliedFilterChips';
import { EmptyState } from './ui/EmptyState';
import { FilterChipGroup } from './ui/FilterChipGroup';
import { InlineAlert } from './ui/InlineAlert';
import { MetricCard } from './ui/MetricCard';
import { PaginationControls } from './ui/PaginationControls';
import { SearchBar } from './ui/SearchBar';

type AppealDrawerMode = 'review' | 'create' | 'edit' | 'snapshot' | null;
type HealthTone = 'default' | 'success' | 'warning' | 'danger';

const defaultSnapshotForm = () => ({
  count: '',
  source: '',
  capturedAt: '',
});

const parseMoneyInput = (value: string, currency: string): MoneyInput | null => {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const numeric = Number.parseFloat(trimmed);
  if (!Number.isFinite(numeric)) {
    throw new Error('Enter a valid amount.');
  }

  const resolvedCurrency = currency.trim().length > 0 ? currency.trim().toUpperCase() : 'GBP';
  return { value: numeric, currencyCode: resolvedCurrency };
};

const parseTargetSolicited = (value: string): number | null => {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error('Target solicited count must be a non-negative integer.');
  }
  return parsed;
};

const formatMoney = (amount?: { value?: number; currencyCode?: string } | null) => {
  if (!amount || typeof amount.value !== 'number') {
    return '—';
  }
  const currency = (amount.currencyCode ?? 'GBP').toUpperCase();
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(amount.value);
};

const formatRate = (rate?: number | null) => {
  if (rate === undefined || rate === null) {
    return '—';
  }
  return `${(rate * 100).toFixed(1)}%`;
};

const formatDate = (value?: string | null) => {
  if (!value) {
    return '—';
  }
  try {
    return new Intl.DateTimeFormat('en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(value));
  } catch {
    return value;
  }
};

const formatAppealType = (value?: string | null): string =>
  value ? value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Unspecified';

const getDateValue = (value?: string | null): Date | null => {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getDaysUntil = (value?: string | null): number | null => {
  const date = getDateValue(value);
  if (!date) {
    return null;
  }
  const diff = date.getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
};

const getGoalProgress = (appeal?: AppealRecord | null): number | null => {
  const goal = appeal?.goalAmount?.value;
  const raised = appeal?.raisedAmount?.value ?? 0;
  if (typeof goal !== 'number' || goal <= 0) {
    return null;
  }
  return Math.max(0, raised / goal);
};

const getAppealLifecycle = (appeal: AppealRecord): 'upcoming' | 'live' | 'ended' | 'open' => {
  const now = Date.now();
  const start = getDateValue(appeal.startDate)?.getTime();
  const end = getDateValue(appeal.endDate)?.getTime();

  if (typeof start === 'number' && start > now) {
    return 'upcoming';
  }
  if (typeof end === 'number' && end < now) {
    return 'ended';
  }
  if (typeof start === 'number' || typeof end === 'number') {
    return 'live';
  }
  return 'open';
};

const getAppealHealth = (
  appeal: AppealRecord,
): { label: string; tone: HealthTone; message: string } => {
  const lifecycle = getAppealLifecycle(appeal);
  const progress = getGoalProgress(appeal);
  const giftCount = appeal.giftCount ?? 0;
  const targetSolicited = appeal.targetSolicitedCount ?? 0;
  const daysUntilEnd = getDaysUntil(appeal.endDate);

  if (progress !== null && progress >= 1) {
    return {
      label: 'Goal reached',
      tone: 'success',
      message: 'Raised income has already met or exceeded the stated appeal target.',
    };
  }

  if (lifecycle === 'upcoming') {
    return {
      label: 'Upcoming',
      tone: 'default',
      message: 'The appeal has future dates set, so this is mainly setup and readiness review.',
    };
  }

  if (lifecycle === 'ended') {
    return {
      label: progress !== null && progress < 1 ? 'Closed below goal' : 'Closed',
      tone: progress !== null && progress < 1 ? 'warning' : 'default',
      message:
        progress !== null && progress < 1
          ? 'The appeal end date has passed and the current total is still short of goal.'
          : 'The appeal end date has passed; use this view for retrospective performance review.',
    };
  }

  if (giftCount === 0 && targetSolicited > 0) {
    return {
      label: 'Needs first gifts',
      tone: 'warning',
      message: 'A solicitation target exists, but no attributed gifts have landed yet.',
    };
  }

  if (progress !== null && progress < 0.35 && daysUntilEnd !== null && daysUntilEnd <= 14) {
    return {
      label: 'At risk',
      tone: 'warning',
      message: 'This appeal is approaching its end date while still materially below target.',
    };
  }

  if (progress !== null && progress >= 0.75) {
    return {
      label: 'On track',
      tone: 'success',
      message: 'The current totals are moving well against the stated goal.',
    };
  }

  if (lifecycle === 'live') {
    return {
      label: 'Live',
      tone: 'default',
      message: 'This appeal is currently active and ready for ongoing performance review.',
    };
  }

  return {
    label: 'Open-ended',
    tone: 'default',
    message: 'No explicit date window is set, so review is driven by gifts, donors, and snapshots.',
  };
};

const getSnapshotHealth = (
  snapshot: SolicitationSnapshotRecord | null,
): { label: string; tone: 'info' | 'warning' | 'success'; message: string } => {
  if (!snapshot) {
    return {
      label: 'No baseline yet',
      tone: 'warning',
      message: 'Log a solicitation count to make response-rate review more trustworthy.',
    };
  }

  const daysOld = getDaysUntil(snapshot.capturedAt);
  if (daysOld !== null && daysOld < -45) {
    return {
      label: 'Snapshot stale',
      tone: 'warning',
      message: 'The latest solicitation baseline is older than 45 days and may no longer reflect active outreach.',
    };
  }

  return {
    label: 'Snapshot current',
    tone: 'success',
    message: 'A recent solicitation baseline exists for response-rate interpretation.',
  };
};

const toneChipClass: Record<HealthTone, string> = {
  default: 'f-border-slate-200 f-bg-slate-100 f-text-slate-700',
  success: 'f-border-emerald-200 f-bg-emerald-50 f-text-emerald-700',
  warning: 'f-border-amber-200 f-bg-amber-50 f-text-amber-700',
  danger: 'f-border-rose-200 f-bg-rose-50 f-text-rose-700',
};

const healthToAlertTone = (tone: HealthTone): 'info' | 'warning' | 'success' | 'error' => {
  if (tone === 'success') {
    return 'success';
  }
  if (tone === 'warning') {
    return 'warning';
  }
  if (tone === 'danger') {
    return 'error';
  }
  return 'info';
};

export function AppealsView(): JSX.Element {
  const {
    options: fundOptions,
    loading: fundsLoading,
    error: fundsError,
  } = useFundOptions();
  const [drawerMode, setDrawerMode] = useState<AppealDrawerMode>(null);

  const [createForm, setCreateForm] = useState<AppealFormState>(createEmptyAppealForm);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createStatus, setCreateStatus] = useState<'idle' | 'saving'>('idle');
  const [editForm, setEditForm] = useState<AppealFormState>(createEmptyAppealForm);
  const [editError, setEditError] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<'idle' | 'saving'>('idle');

  const [snapshotForm, setSnapshotForm] = useState(defaultSnapshotForm);
  const [snapshotStatus, setSnapshotStatus] = useState<'idle' | 'saving'>('idle');
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const {
    appeals,
    appealsLoading,
    appealsError,
    selectedAppealId,
    setSelectedAppealId,
    search,
    setSearch,
    filter,
    setFilter,
    sort,
    setSort,
    page: currentPage,
    setPage,
    pageSize,
    setPageSize,
    pagedAppeals,
    sortedAppeals,
    selectedAppealRecord,
    activeFilterChips,
    hasActiveFilters,
    totalRaised,
    totalGifts,
    liveCount,
    attentionCount,
    goalReachedCount,
    refreshAppeals,
  } = useAppealsBrowser({
    getAppealHealth,
    getGoalProgress,
    getAppealLifecycle,
  });
  const {
    filteredSnapshots,
    latestSnapshot,
    snapshotLoading,
    snapshotFetchError,
    loadSnapshots,
  } = useAppealSnapshots(selectedAppealId);

  const buildAppealPayloadFromForm = (form: AppealFormState): AppealCreateRequest => {
    const goalAmount = parseMoneyInput(form.goalAmountValue, form.goalAmountCurrency);
    const budgetAmount = parseMoneyInput(form.budgetAmountValue, form.budgetAmountCurrency);
    const targetSolicitedCount = parseTargetSolicited(form.targetSolicitedCount);
    const name = form.name.trim();

    if (!name) {
      throw new Error('Appeal name is required.');
    }

    return {
      name,
      appealType: form.type.trim() || undefined,
      defaultFundId: form.defaultFundId.trim() || undefined,
      startDate: form.startDate.trim() || undefined,
      endDate: form.endDate.trim() || undefined,
      description: form.description.trim() || undefined,
      goalAmount: goalAmount ?? undefined,
      budgetAmount: budgetAmount ?? undefined,
      targetSolicitedCount: targetSolicitedCount ?? undefined,
    };
  };

  const mapAppealToForm = (appeal: AppealRecord): AppealFormState => ({
    name: appeal.name ?? '',
    type: appeal.appealType ?? '',
    defaultFundId: appeal.defaultFundId ?? '',
    startDate: appeal.startDate ?? '',
    endDate: appeal.endDate ?? '',
    goalAmountValue:
      appeal.goalAmount?.value !== undefined && appeal.goalAmount?.value !== null
        ? String(appeal.goalAmount.value)
        : '',
    goalAmountCurrency: appeal.goalAmount?.currencyCode ?? 'GBP',
    budgetAmountValue:
      appeal.budgetAmount?.value !== undefined && appeal.budgetAmount?.value !== null
        ? String(appeal.budgetAmount.value)
        : '',
    budgetAmountCurrency: appeal.budgetAmount?.currencyCode ?? 'GBP',
    targetSolicitedCount:
      appeal.targetSolicitedCount !== undefined && appeal.targetSolicitedCount !== null
        ? String(appeal.targetSolicitedCount)
        : '',
    description: appeal.description ?? '',
  });

  const selectedDefaultFund = useMemo(
    () =>
      fundOptions.find((fund) => fund.id === selectedAppealRecord?.defaultFundId) ?? null,
    [fundOptions, selectedAppealRecord?.defaultFundId],
  );

  const snapshotHealth = getSnapshotHealth(latestSnapshot);
  const selectedHealth = selectedAppealRecord ? getAppealHealth(selectedAppealRecord) : null;
  const selectedProgress = getGoalProgress(selectedAppealRecord);

  useEffect(() => {
    if (selectedAppealRecord && drawerMode === 'edit') {
      setEditForm(mapAppealToForm(selectedAppealRecord));
    }
  }, [selectedAppealRecord, drawerMode]);

  const closeDrawer = () => {
    setDrawerMode(null);
    setCreateError(null);
    setEditError(null);
    setSnapshotError(null);
  };

  const openCreateDrawer = () => {
    setCreateForm(createEmptyAppealForm());
    setCreateError(null);
    setDrawerMode('create');
  };

  const openReviewDrawer = (appealId?: string) => {
    if (appealId) {
      setSelectedAppealId(appealId);
    }
    setDrawerMode('review');
  };

  const openEditDrawer = () => {
    if (!selectedAppealRecord) {
      return;
    }
    setEditForm(mapAppealToForm(selectedAppealRecord));
    setEditError(null);
    setDrawerMode('edit');
  };

  const openSnapshotDrawer = () => {
    if (!selectedAppealRecord) {
      return;
    }
    setSnapshotForm(defaultSnapshotForm());
    setSnapshotError(null);
    setDrawerMode('snapshot');
  };

  const handleCreateSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createStatus === 'saving') {
      return;
    }

    try {
      setCreateStatus('saving');
      setCreateError(null);

      const payload = buildAppealPayloadFromForm(createForm);
      const createdAppealId = await createAppeal(payload);
      setSelectedAppealId(createdAppealId);
      closeDrawer();
      await refreshAppeals();
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Failed to create appeal.');
    } finally {
      setCreateStatus('idle');
    }
  };

  const handleEditSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (editStatus === 'saving' || !selectedAppealId) {
      return;
    }

    try {
      setEditStatus('saving');
      setEditError(null);

      const payload = buildAppealPayloadFromForm(editForm);
      await updateAppeal(selectedAppealId, payload);
      closeDrawer();
      await refreshAppeals();
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Failed to update appeal.');
    } finally {
      setEditStatus('idle');
    }
  };

  const handleSnapshotSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedAppealId || snapshotStatus === 'saving') {
      return;
    }

    try {
      setSnapshotStatus('saving');
      setSnapshotError(null);

      const countTrimmed = snapshotForm.count.trim();
      if (countTrimmed.length === 0) {
        throw new Error('Provide a solicited count.');
      }
      const count = Number.parseInt(countTrimmed, 10);
      if (!Number.isFinite(count) || count <= 0) {
        throw new Error('Solicited count must be a positive integer.');
      }

      await createSolicitationSnapshot(selectedAppealId, {
        countSolicited: count,
        source: snapshotForm.source.trim() || undefined,
        capturedAt: snapshotForm.capturedAt.trim() || undefined,
      });

      setSnapshotForm(defaultSnapshotForm());
      closeDrawer();
      await loadSnapshots(selectedAppealId);
      await refreshAppeals();
    } catch (error) {
      setSnapshotError(
        error instanceof Error ? error.message : 'Failed to log solicitation snapshot.',
      );
    } finally {
      setSnapshotStatus('idle');
    }
  };

  const renderDrawer = (): JSX.Element | null => {
    if (drawerMode === 'review' && selectedAppealRecord) {
      return (
        <>
          <div className="drawer-header">
            <div>
              <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
                Appeal review
              </p>
              <h3>{selectedAppealRecord.name ?? 'Untitled appeal'}</h3>
            </div>
            <button type="button" className="f-btn--ghost" onClick={closeDrawer}>
              Close
            </button>
          </div>

          <section className="drawer-section f-space-y-4">
            <div className="f-flex f-gap-2 f-flex-wrap">
              <span className="f-inline-flex f-items-center f-rounded-full f-border f-border-slate-200 f-bg-slate-100 f-px-2.5 f-py-1 f-text-[11px] f-font-semibold f-text-slate-700">
                {formatAppealType(selectedAppealRecord.appealType)}
              </span>
              {selectedHealth ? (
                <span
                  className={`f-inline-flex f-items-center f-rounded-full f-border f-px-2.5 f-py-1 f-text-[11px] f-font-semibold ${toneChipClass[selectedHealth.tone]}`}
                >
                  {selectedHealth.label}
                </span>
              ) : null}
            </div>

            <p className="f-m-0 f-text-sm f-text-slate-600">
              {selectedAppealRecord.description?.trim() ||
                'This appeal does not yet have a narrative description. Use the edit drawer to add one.'}
            </p>

            {selectedHealth ? (
              <InlineAlert
                tone={healthToAlertTone(selectedHealth.tone)}
                role="status"
                message={selectedHealth.message}
              />
            ) : null}

            <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
              <MetricCard
                label="Raised"
                value={formatMoney(selectedAppealRecord.raisedAmount)}
                tone={(selectedAppealRecord.raisedAmount?.value ?? 0) > 0 ? 'success' : 'default'}
                hint="Attributed income so far"
              />
              <MetricCard
                label="Goal"
                value={formatMoney(selectedAppealRecord.goalAmount)}
                hint="Configured target amount"
              />
              <MetricCard
                label="Gifts"
                value={selectedAppealRecord.giftCount ?? '—'}
                hint="Attributed gift records"
              />
              <MetricCard
                label="Donors"
                value={selectedAppealRecord.donorCount ?? '—'}
                hint="Unique donors attributed"
              />
            </div>
          </section>

          <section className="drawer-section f-space-y-4">
            <div className="drawer-section-header">
              <h4>Performance overview</h4>
            </div>

            <div className="f-grid f-grid-cols-1 xl:f-grid-cols-[minmax(0,1.2fr)_minmax(240px,0.8fr)] f-gap-4">
              <div className="f-rounded-2xl f-border f-border-slate-200 f-bg-slate-50/70 f-p-4 f-space-y-3">
                <div className="f-flex f-items-center f-justify-between f-gap-3">
                  <div>
                    <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      Goal progress
                    </p>
                    <p className="f-m-0 f-text-sm f-text-slate-600">
                      Review pacing and target attainment for this appeal.
                    </p>
                  </div>
                  <p className="f-m-0 f-text-lg f-font-semibold f-text-ink">
                    {selectedProgress !== null ? `${Math.min(selectedProgress * 100, 999).toFixed(0)}%` : '—'}
                  </p>
                </div>

                {selectedProgress !== null ? (
                  <>
                    <div className="f-h-3 f-rounded-full f-bg-slate-200">
                      <div
                        className={`f-h-full f-rounded-full ${
                          selectedProgress >= 1
                            ? 'f-bg-emerald-500'
                            : selectedProgress >= 0.5
                              ? 'f-bg-primary'
                              : 'f-bg-amber-500'
                        }`}
                        style={{ width: `${Math.min(selectedProgress * 100, 100)}%` }}
                      />
                    </div>
                    <p className="f-m-0 f-text-sm f-text-slate-600">
                      {formatMoney(selectedAppealRecord.raisedAmount)} raised against a goal of{' '}
                      {formatMoney(selectedAppealRecord.goalAmount)}.
                    </p>
                  </>
                ) : (
                  <EmptyState message="Add a goal amount in the edit drawer to make pacing easier to review here." />
                )}
              </div>

              <div className="f-rounded-2xl f-border f-border-slate-200 f-bg-white f-p-4 f-space-y-3">
                <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                  Operating context
                </p>
                <dl className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-3">
                  <div>
                    <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      Response rate
                    </dt>
                    <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                      {formatRate(selectedAppealRecord.responseRate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      Cost per £
                    </dt>
                    <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                      {selectedAppealRecord.costPerPound
                        ? `£${selectedAppealRecord.costPerPound.toFixed(2)}`
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      Last gift
                    </dt>
                    <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                      {formatDate(selectedAppealRecord.lastGiftAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      Default fund
                    </dt>
                    <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                      {selectedDefaultFund
                        ? `${selectedDefaultFund.name ?? 'Untitled fund'}${selectedDefaultFund.code ? ` (${selectedDefaultFund.code})` : ''}`
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      Start
                    </dt>
                    <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                      {formatDate(selectedAppealRecord.startDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                      End
                    </dt>
                    <dd className="f-m-0 f-text-sm f-font-medium f-text-ink">
                      {formatDate(selectedAppealRecord.endDate)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          <section className="drawer-section f-space-y-4">
            <div className="drawer-section-header">
              <h4>Solicitation history</h4>
            </div>

            <InlineAlert
              tone={snapshotHealth.tone}
              role="status"
              message={snapshotHealth.message}
            />

            {snapshotFetchError ? (
              <div className="f-alert f-alert--error">{snapshotFetchError}</div>
            ) : snapshotLoading ? (
              <div className="f-state-block">Loading solicitation history…</div>
            ) : filteredSnapshots.length === 0 ? (
              <EmptyState message="No solicitation snapshots yet. Log a count to anchor response-rate review." />
            ) : (
              <div className="f-overflow-hidden f-rounded-xl f-border f-border-slate-200">
                <table className="f-min-w-full f-text-sm">
                  <thead className="f-bg-slate-50">
                    <tr>
                      <th className="f-px-4 f-py-3 f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                        Captured
                      </th>
                      <th className="f-px-4 f-py-3 f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                        Solicited
                      </th>
                      <th className="f-px-4 f-py-3 f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                        Source
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSnapshots.map((snapshot) => (
                      <tr key={snapshot.id} className="f-border-t f-border-slate-200">
                        <td className="f-px-4 f-py-3 f-text-slate-800">
                          {formatDate(snapshot.capturedAt)}
                        </td>
                        <td className="f-px-4 f-py-3 f-font-semibold f-text-ink">
                          {snapshot.countSolicited ?? '—'}
                        </td>
                        <td className="f-px-4 f-py-3 f-text-slate-600">
                          {snapshot.source ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <ActionFooter
            left={
              <button type="button" className="f-btn--ghost" onClick={closeDrawer}>
                Close
              </button>
            }
            right={
              <>
                <button type="button" className="f-btn--secondary" onClick={() => setDrawerMode('snapshot')}>
                  Log snapshot
                </button>
                <button type="button" className="f-btn--primary" onClick={() => setDrawerMode('edit')}>
                  Edit appeal
                </button>
              </>
            }
          />
        </>
      );
    }

    if (drawerMode === 'create') {
      return (
        <>
          <div className="drawer-header">
            <div>
              <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
                Appeal setup
              </p>
              <h3>Create appeal</h3>
            </div>
            <button type="button" className="f-btn--ghost" onClick={closeDrawer}>
              Close
            </button>
          </div>
          <AppealForm
            formId="appeal-create-form"
            formState={createForm}
            isSubmitting={createStatus === 'saving'}
            error={createError}
            fundOptions={fundOptions}
            fundsLoading={fundsLoading}
            fundsError={fundsError}
            idPrefix="create"
            onChange={(changes) =>
              setCreateForm((current) => ({
                ...current,
                ...changes,
              }))
            }
            onSubmit={handleCreateSubmit}
          />
          <ActionFooter
            left={
              <button type="button" className="f-btn--ghost" onClick={closeDrawer}>
                Cancel
              </button>
            }
            right={
              <button
                type="submit"
                className="f-btn--primary"
                form="appeal-create-form"
                disabled={createStatus === 'saving'}
              >
                {createStatus === 'saving' ? 'Saving…' : 'Create appeal'}
              </button>
            }
          />
        </>
      );
    }

    if (drawerMode === 'edit' && selectedAppealRecord) {
      return (
        <>
          <div className="drawer-header">
            <div>
              <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
                Appeal review
              </p>
              <h3>Edit appeal</h3>
            </div>
            <button type="button" className="f-btn--ghost" onClick={closeDrawer}>
              Close
            </button>
          </div>
          <AppealForm
            formId="appeal-edit-form"
            formState={editForm}
            isSubmitting={editStatus === 'saving'}
            error={editError}
            fundOptions={fundOptions}
            fundsLoading={fundsLoading}
            fundsError={fundsError}
            idPrefix="edit"
            onChange={(changes) =>
              setEditForm((current) => ({
                ...current,
                ...changes,
              }))
            }
            onSubmit={handleEditSubmit}
          />
          <ActionFooter
            left={
              <button type="button" className="f-btn--ghost" onClick={closeDrawer}>
                Cancel
              </button>
            }
            right={
              <button
                type="submit"
                className="f-btn--primary"
                form="appeal-edit-form"
                disabled={editStatus === 'saving'}
              >
                {editStatus === 'saving' ? 'Updating…' : 'Update appeal'}
              </button>
            }
          />
        </>
      );
    }

    if (drawerMode === 'snapshot' && selectedAppealRecord) {
      return (
        <>
          <div className="drawer-header">
            <div>
              <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
                Solicitation review
              </p>
              <h3>Log snapshot</h3>
            </div>
            <button type="button" className="f-btn--ghost" onClick={closeDrawer}>
              Close
            </button>
          </div>

          <section className="drawer-section">
            <div className="drawer-section-header">
              <h4>Appeal context</h4>
            </div>
            <dl className="drawer-meta compact">
              <div>
                <dt>Appeal</dt>
                <dd>{selectedAppealRecord.name ?? 'Untitled appeal'}</dd>
              </div>
              <div>
                <dt>Type</dt>
                <dd>{formatAppealType(selectedAppealRecord.appealType)}</dd>
              </div>
              <div>
                <dt>Latest snapshot</dt>
                <dd>{latestSnapshot ? formatDate(latestSnapshot.capturedAt) : '—'}</dd>
              </div>
              <div>
                <dt>Response rate</dt>
                <dd>{formatRate(selectedAppealRecord.responseRate)}</dd>
              </div>
            </dl>
          </section>

          <form id="appeal-snapshot-form" className="f-space-y-4" onSubmit={handleSnapshotSubmit}>
            <section className="drawer-section">
              <div className="drawer-section-header">
                <h4>Snapshot details</h4>
              </div>
              <div className="f-grid f-grid-cols-1 f-gap-4">
                <div className="f-field">
                  <label htmlFor="snapshot-count" className="f-field-label">
                    Solicited count
                  </label>
                  <input
                    id="snapshot-count"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    className="f-input"
                    value={snapshotForm.count}
                    onChange={(event) =>
                      setSnapshotForm((current) => ({
                        ...current,
                        count: event.target.value,
                      }))
                    }
                    required
                  />
                </div>
                <div className="f-field">
                  <label htmlFor="snapshot-source" className="f-field-label">
                    Source
                  </label>
                  <input
                    id="snapshot-source"
                    type="text"
                    className="f-input"
                    value={snapshotForm.source}
                    onChange={(event) =>
                      setSnapshotForm((current) => ({
                        ...current,
                        source: event.target.value,
                      }))
                    }
                    placeholder="Mailchimp audience, DM lot, event desk, etc."
                  />
                </div>
                <div className="f-field">
                  <label htmlFor="snapshot-captured" className="f-field-label">
                    Captured at
                  </label>
                  <input
                    id="snapshot-captured"
                    type="datetime-local"
                    className="f-input"
                    value={snapshotForm.capturedAt}
                    onChange={(event) =>
                      setSnapshotForm((current) => ({
                        ...current,
                        capturedAt: event.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            </section>
            {snapshotError ? <div className="f-alert f-alert--error">{snapshotError}</div> : null}
          </form>

          <ActionFooter
            left={
              <button type="button" className="f-btn--ghost" onClick={closeDrawer}>
                Cancel
              </button>
            }
            right={
              <button
                type="submit"
                className="f-btn--primary"
                form="appeal-snapshot-form"
                disabled={snapshotStatus === 'saving'}
              >
                {snapshotStatus === 'saving' ? 'Logging…' : 'Log snapshot'}
              </button>
            }
          />
        </>
      );
    }

    return null;
  };

  return (
    <section className="f-space-y-4">
      <SummaryBand>
        <div className="f-space-y-3">
          <div className="f-flex f-flex-col lg:f-flex-row lg:f-items-center lg:f-justify-between f-gap-3">
            <h2 className="f-m-0 f-text-base f-font-semibold f-text-ink">Appeal browser</h2>
            <div className="f-flex f-gap-2 f-flex-wrap">
              <button type="button" className="f-btn--primary" onClick={openCreateDrawer}>
                New appeal
              </button>
            </div>
          </div>

          <div className="f-grid f-grid-cols-2 xl:f-grid-cols-4 f-gap-2">
            <MetricCard label="Appeals in view" value={sortedAppeals.length} hint="Current search and filter scope" />
            <MetricCard
              label="Live now"
              value={liveCount}
              tone={liveCount > 0 ? 'success' : 'default'}
              hint="Appeals in an active date window"
            />
            <MetricCard
              label="Raised total"
              value={formatMoney({ value: totalRaised, currencyCode: 'GBP' })}
              tone={totalRaised > 0 ? 'success' : 'default'}
              hint="Combined attributed income"
            />
            <MetricCard
              label="Gifts tracked"
              value={totalGifts}
              tone={totalGifts > 0 ? 'default' : 'warning'}
              hint="Attributed gifts across the current view"
            />
          </div>

          <div className="f-grid f-grid-cols-1 lg:f-grid-cols-5 f-gap-2">
            <div className="lg:f-col-span-2 f-space-y-2">
              <FilterChipGroup
                items={[
                  {
                    id: 'all',
                    label: 'All appeals',
                    count: appeals.length,
                    active: filter === 'all',
                    onClick: () => setFilter('all'),
                  },
                  {
                    id: 'live',
                    label: 'Live now',
                    count: appeals.filter((appeal) => getAppealLifecycle(appeal) === 'live').length,
                    active: filter === 'live',
                    onClick: () => setFilter('live'),
                  },
                  {
                    id: 'needs-attention',
                    label: 'Needs attention',
                    count: attentionCount,
                    active: filter === 'needs-attention',
                    onClick: () => setFilter('needs-attention'),
                  },
                  {
                    id: 'goal-reached',
                    label: 'Goal reached',
                    count: goalReachedCount,
                    active: filter === 'goal-reached',
                    onClick: () => setFilter('goal-reached'),
                  },
                ]}
              />
            </div>
            <div className="lg:f-col-span-1">
              <div className="f-field">
                <label className="f-field-label f-sr-only">Sort</label>
                <select
                  className="f-input f-h-10"
                  value={sort}
                  onChange={(event) => setSort(event.target.value as AppealSort)}
                >
                  {APPEAL_SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="lg:f-col-span-2">
              <SearchBar
                label="Search appeals"
                placeholder="Search by name, type, or description"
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
                    setFilter('all');
                    setSearch('');
                    setSort('name-asc');
                  }
                : undefined
            }
          />
        </div>
      </SummaryBand>

      {appealsLoading ? (
        <div className="f-state-block">Loading appeals…</div>
      ) : appealsError ? (
        <div className="f-alert f-alert--error">{appealsError}</div>
      ) : appeals.length === 0 ? (
        <EmptyState message="No appeals yet. Create the first appeal to start reviewing fundraising performance." />
      ) : (
        <section className="f-card f-space-y-4 f-p-4">
            <div className="f-flex f-items-start f-justify-between f-gap-3">
              <div>
                <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                  Appeal list
                </p>
                <h3 className="f-m-0.5 f-text-lg f-font-semibold f-text-ink">
                  Open an appeal to review performance in the drawer
                </h3>
              </div>
              <span className="f-inline-flex f-items-center f-rounded-full f-bg-slate-100 f-px-2.5 f-py-1 f-text-xs f-font-semibold f-text-slate-600">
                {sortedAppeals.length}
              </span>
            </div>

            {sortedAppeals.length === 0 ? (
              <EmptyState message="No appeals match the current search and filter combination." />
            ) : (
              <div className="f-grid f-grid-cols-1 xl:f-grid-cols-2 f-gap-3">
                {pagedAppeals.map((appeal) => {
                  const health = getAppealHealth(appeal);
                  const progress = getGoalProgress(appeal);
                  const isSelected = appeal.id === selectedAppealId;

                  return (
                    <button
                      key={appeal.id}
                      type="button"
                      className={`f-w-full f-text-left f-rounded-xl f-border f-p-4 f-transition ${
                        isSelected
                          ? 'f-border-primary f-bg-primary/5 f-shadow-sm'
                          : 'f-border-slate-200 f-bg-white hover:f-border-slate-300 hover:f-bg-slate-50/70'
                      }`}
                      onClick={() => openReviewDrawer(appeal.id)}
                      aria-pressed={isSelected}
                    >
                      <div className="f-flex f-items-start f-justify-between f-gap-3">
                        <div className="f-space-y-1">
                          <p className="f-m-0 f-text-sm f-font-semibold f-text-ink">
                            {appeal.name ?? 'Untitled appeal'}
                          </p>
                          <p className="f-m-0 f-text-xs f-text-slate-500">
                            {formatAppealType(appeal.appealType)} · {formatDate(appeal.startDate)} to{' '}
                            {formatDate(appeal.endDate)}
                          </p>
                        </div>
                        <span
                          className={`f-inline-flex f-items-center f-rounded-full f-border f-px-2.5 f-py-1 f-text-[11px] f-font-semibold ${toneChipClass[health.tone]}`}
                        >
                          {health.label}
                        </span>
                      </div>

                      {appeal.description ? (
                        <p className="f-m-0 f-mt-2 f-text-sm f-text-slate-600">
                          {appeal.description}
                        </p>
                      ) : null}

                      <div className="f-mt-3 f-grid f-grid-cols-2 lg:f-grid-cols-4 f-gap-2">
                        <div className="f-rounded-lg f-bg-slate-50 f-px-2.5 f-py-2">
                          <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                            Raised
                          </p>
                          <p className="f-m-0 f-mt-1 f-text-sm f-font-semibold f-text-ink">
                            {formatMoney(appeal.raisedAmount)}
                          </p>
                        </div>
                        <div className="f-rounded-lg f-bg-slate-50 f-px-2.5 f-py-2">
                          <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                            Gifts
                          </p>
                          <p className="f-m-0 f-mt-1 f-text-sm f-font-semibold f-text-ink">
                            {appeal.giftCount ?? '—'}
                          </p>
                        </div>
                        <div className="f-rounded-lg f-bg-slate-50 f-px-2.5 f-py-2">
                          <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                            Goal pace
                          </p>
                          <p className="f-m-0 f-mt-1 f-text-sm f-font-semibold f-text-ink">
                            {progress !== null ? `${Math.min(progress * 100, 999).toFixed(0)}%` : '—'}
                          </p>
                        </div>
                        <div className="f-rounded-lg f-bg-slate-50 f-px-2.5 f-py-2">
                          <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
                            Response
                          </p>
                          <p className="f-m-0 f-mt-1 f-text-sm f-font-semibold f-text-ink">
                            {formatRate(appeal.responseRate)}
                          </p>
                        </div>
                      </div>

                      <div className="f-mt-3 f-flex f-items-center f-justify-between f-gap-3">
                        <p className="f-m-0 f-text-xs f-text-slate-500">
                          Last gift {formatDate(appeal.lastGiftAt)}
                        </p>
                        <span className="f-text-xs f-font-semibold f-text-primary">
                          Review appeal
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
        </section>
      )}

      {!appealsLoading && !appealsError && appeals.length > 0 ? (
        <PaginationControls
          page={currentPage}
          pageSize={pageSize}
          totalItems={sortedAppeals.length}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[12, 24, 48]}
          itemLabel="appeals"
        />
      ) : null}

      <ActionDrawer
        open={drawerMode !== null}
        onClose={closeDrawer}
        width="wide"
        ariaLabel="Appeal actions drawer"
      >
        {renderDrawer()}
      </ActionDrawer>
    </section>
  );
}
