import { useEffect, useMemo, useState } from 'react';
import { DrawerHeader } from './DrawerHeader';
import { DrawerReviewSection } from './DrawerReviewSection';
import { DrawerDetailsSection } from './DrawerDetailsSection';
import { DrawerStatusSummary } from './DrawerStatusSummary';
import { GiftDrawerFocus } from './types';
import { useGiftStagingDrawerController } from '../../hooks/useGiftStagingDrawerController';
import { useStagingDonorHydration } from '../../hooks/useStagingDonorHydration';
import { fallbackLinkedDonorDisplay } from '../../utils/donorAdapters';
import { DonorDisplay } from '../../types/donor';
import { useDonorSearch } from '../../hooks/useDonorSearch';
import { DonorSearchModal } from '../manual-entry/DonorSearchModal';
import {
  getProcessingDiagnosticsDisplay,
  getTrustPostureLabel,
} from './processingDiagnosticsUtils';
import { ActionDrawer } from '../operations-shell/ActionDrawer';
import { ActionFooter } from '../ui/ActionFooter';
import { DrawerSection } from '../ui/DrawerSection';
import { EmptyState } from '../ui/EmptyState';
import { InlineAlert } from '../ui/InlineAlert';

interface GiftStagingDrawerProps {
  stagingId: string | null;
  focus?: GiftDrawerFocus;
  onClose: () => void;
  onRefreshList: () => void;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: '2-digit',
});

const currencyFormatters = new Map<string, Intl.NumberFormat>();

function formatCompactAmount(amountMicros?: number, currencyCode?: string | null): string {
  if (typeof amountMicros !== 'number' || !Number.isFinite(amountMicros)) {
    return '—';
  }
  const currency = currencyCode?.trim().toUpperCase() || 'GBP';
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
  return formatter.format(amountMicros / 1_000_000);
}

function formatCompactDate(value?: string): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return dateFormatter.format(date);
}

export function GiftStagingDrawer({
  stagingId,
  focus = 'overview',
  onClose,
  onRefreshList,
}: GiftStagingDrawerProps): JSX.Element | null {
  const [showRawPayload, setShowRawPayload] = useState(false);
  const [donorPanelExpanded, setDonorPanelExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<'donor' | 'details' | 'audit'>('donor');
  const {
    detail,
    loading,
    error,
    reload,
    appealOptions,
    appealsLoading,
    appealError,
    fundOptions,
    fundsLoading,
    fundError,
    editForm,
    handleFieldChange,
    handleInKindEditToggle,
    handleSaveEdits,
    handleMarkReady,
    handleProcessNow,
    handleAssignDonor,
    actionBusy,
    actionError,
    actionNotice,
    dedupeStatusLabel,
    dedupeDiagnostics,
    intentOptions,
  } = useGiftStagingDrawerController(stagingId, focus, onRefreshList);

  const candidateIds = dedupeDiagnostics?.candidateDonorIds ?? [];
  const matchedId = dedupeDiagnostics?.matchedDonorId;
  const uniqueIds = Array.from(
    new Set([...candidateIds, matchedId, detail?.donorId].filter(Boolean) as string[]),
  );
  const { candidates: hydratedCandidates } = useStagingDonorHydration(uniqueIds);
  const donorSearch = useDonorSearch();
  const openDonorSearch = () => {
    void donorSearch.openWithSearch({
      firstName: detail?.donorFirstName ?? undefined,
      lastName: detail?.donorLastName ?? undefined,
      email: detail?.donorEmail ?? undefined,
    });
  };

  const classifiedDuplicates = hydratedCandidates.map((candidate) => ({
    match: candidate,
    tier: dedupeDiagnostics?.matchType === 'email' ? 'exact' : 'review',
  }));

  let selectedDonor: DonorDisplay | undefined;
  if (detail?.donorId) {
    selectedDonor = hydratedCandidates.find((c) => c.id === detail.donorId);
    if (!selectedDonor) {
      // Fallback display; best-effort.
      selectedDonor = fallbackLinkedDonorDisplay(detail.donorId);
    }
  }

  const diagnostics = useMemo(
    () => getProcessingDiagnosticsDisplay(detail?.processingDiagnostics),
    [detail?.processingDiagnostics],
  );
  const trustLabel = getTrustPostureLabel(detail?.intakeSource);
  const donorDisplayName = useMemo(() => {
    const fullName = [detail?.donorFirstName, detail?.donorLastName]
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      .join(' ')
      .trim();
    return fullName.length > 0 ? fullName : selectedDonor?.displayName ?? 'Unnamed donor';
  }, [detail?.donorFirstName, detail?.donorLastName, selectedDonor]);
  const amountDisplay = formatCompactAmount(detail?.amountMicros, detail?.currencyCode);
  const giftDateDisplay = formatCompactDate(detail?.giftDate);
  const statusTone =
    detail?.processingStatus === 'process_failed'
      ? 'failed'
      : detail?.processingStatus === 'ready_for_process'
        ? 'ready'
        : diagnostics.hasBlockers
          ? 'attention'
          : 'review';
  const statusLabel =
    detail?.processingStatus === 'process_failed'
      ? 'Process failed'
      : detail?.processingStatus === 'ready_for_process'
        ? 'Ready'
        : diagnostics.hasBlockers
          ? 'Needs attention'
          : 'In review';
  const donorMatchLabel = useMemo(() => {
    if (!detail) {
      return 'Donor status unknown';
    }
    if (!detail.donorId) {
      return 'Donor missing';
    }
    if (detail.dedupeStatus === 'needs_review') {
      return 'Possible donor match';
    }
    if (dedupeDiagnostics?.matchType === 'email') {
      return 'Auto-matched donor';
    }
    if (dedupeDiagnostics) {
      return 'Donor matched';
    }
    return 'Donor confirmed';
  }, [detail, dedupeDiagnostics]);
  const reviewFocus = useMemo(() => {
    if (!detail) {
      return null;
    }

    const blockers = [...diagnostics.blockers];
    const warnings = [...diagnostics.warnings];

    if (!detail.donorId && !blockers.includes('Donor unresolved')) {
      blockers.unshift('Donor unresolved');
    }

    if (
      detail.dedupeStatus === 'needs_review' &&
      !warnings.includes('Possible duplicate donor')
    ) {
      warnings.unshift('Possible duplicate donor');
    }

    if (diagnostics.isLowIdentityConfidence && !warnings.includes('Low identity confidence')) {
      warnings.push('Low identity confidence');
    }

    if (detail.receiptStatus === 'suppressed' && !warnings.includes('Receipt suppressed')) {
      warnings.push('Receipt suppressed');
    }

    if (detail.processingStatus === 'process_failed') {
      return {
        tone: 'error' as const,
        summary: 'Previous processing failed.',
        recommendation: 'Fix what is needed, then retry.',
        blockers,
        warnings,
      };
    }

    if (detail.processingStatus === 'ready_for_process') {
      return {
        tone: 'success' as const,
        summary: 'This record is ready to process.',
        recommendation: 'Process now, or leave it in the ready queue.',
        blockers,
        warnings,
      };
    }

    if (blockers.length > 0) {
      return {
        tone: 'warning' as const,
        summary: 'Resolve the remaining issues before marking ready.',
        recommendation: 'Clear the blockers, then mark ready.',
        blockers,
        warnings,
      };
    }

    if (warnings.length > 0) {
      return {
        tone: 'info' as const,
        summary: 'Check the warnings before marking ready.',
        recommendation: 'Confirm the warnings, then mark ready.',
        blockers,
        warnings,
      };
    }

    return {
      tone: 'info' as const,
      summary: 'Review the donor, then mark ready.',
      recommendation: 'Confirm the donor decision, then mark ready.',
      blockers,
      warnings,
    };
  }, [detail, diagnostics]);

  useEffect(() => {
    if (!detail) {
      return;
    }
    const shouldExpand =
      !detail.donorId || detail.dedupeStatus === 'needs_review';
    setDonorPanelExpanded(shouldExpand);
  }, [detail?.id, detail?.donorId, detail?.dedupeStatus]);

  useEffect(() => {
    setActiveTab('donor');
    setShowRawPayload(false);
  }, [stagingId]);

  if (!stagingId) {
    return null;
  }

  const shouldShowActionFooter = !loading && !error && Boolean(detail);

  return (
    <ActionDrawer
      open={Boolean(stagingId)}
      onClose={onClose}
      width="wide"
      ariaLabel={stagingId ? `Gift staging review ${stagingId}` : 'Gift staging review'}
    >
      <DrawerHeader
        stagingId={stagingId}
        title="Review staging"
        onClose={onClose}
      />

      {loading ? (
        <EmptyState message="Loading record…" />
      ) : error ? (
        <>
          <InlineAlert tone="error" role="alert" message={error} />
          <div>
            <button
              type="button"
              className="f-btn--secondary"
              style={{ marginTop: '0.75rem' }}
              onClick={() => {
                void reload();
              }}
            >
              Retry
            </button>
          </div>
        </>
      ) : !detail ? (
        <EmptyState message="Record not found." />
      ) : (
        <>
          <DrawerStatusSummary
            detail={detail}
            statusLabel={statusLabel}
            statusTone={statusTone}
            donorDisplayName={donorDisplayName}
            amountDisplay={amountDisplay}
            giftDateDisplay={giftDateDisplay}
            reviewSummary={reviewFocus?.summary}
            actionError={actionError}
            actionNotice={actionNotice}
          />

          <div className="drawer-section-tabs">
            <button
              type="button"
              className={
                activeTab === 'donor'
                  ? 'f-chip f-border-slate-300 f-bg-slate-100 f-text-ink'
                  : 'f-chip f-text-slate-600'
              }
              onClick={() => setActiveTab('donor')}
            >
              Donor
            </button>
            <button
              type="button"
              className={
                activeTab === 'details'
                  ? 'f-chip f-border-slate-300 f-bg-slate-100 f-text-ink'
                  : 'f-chip f-text-slate-600'
              }
              onClick={() => setActiveTab('details')}
            >
              Details
            </button>
            <button
              type="button"
              className={
                activeTab === 'audit'
                  ? 'f-chip f-border-slate-300 f-bg-slate-100 f-text-ink'
                  : 'f-chip f-text-slate-600'
              }
              onClick={() => setActiveTab('audit')}
            >
              Audit
            </button>
          </div>

          {activeTab === 'donor' ? (
            <>
              <DrawerReviewSection
                detail={detail}
                editForm={editForm}
                onFieldChange={handleFieldChange}
                actionBusy={actionBusy}
                loading={loading}
                donorMatchLabel={donorMatchLabel}
                donorPanelExpanded={donorPanelExpanded}
                onToggleDonorPanel={() => setDonorPanelExpanded((prev) => !prev)}
                donorPanel={{
                  selectedDonor,
                  classifiedDuplicates,
                  selectedDuplicateId: detail.donorId ?? null,
                  onSelectDuplicate: (id: string) => {
                    void handleAssignDonor(id);
                  },
                  onOpenSearch: openDonorSearch,
                  onChangeDonor: openDonorSearch,
                  potentialDuplicateMessage: dedupeDiagnostics
                    ? `Possible match (${dedupeDiagnostics.matchType ?? 'review'})`
                    : null,
                  duplicateLookupError: null,
                  disableActions: loading || actionBusy === 'update',
                }}
              />

              {detail.processingStatus === 'process_failed' ? (
                <DrawerSection
                  title="Process failed"
                  action={
                    <button
                      type="button"
                      className="f-btn--secondary"
                      onClick={() => {
                        void handleProcessNow();
                      }}
                      disabled={actionBusy === 'process' || loading}
                    >
                      {actionBusy === 'process' ? 'Retrying…' : 'Retry processing'}
                    </button>
                  }
                >
                  <p className="small-text f-m-0 f-text-danger">
                    {detail.errorDetail ?? 'Unknown error'}
                  </p>
                </DrawerSection>
              ) : null}
            </>
          ) : activeTab === 'details' ? (
            <DrawerDetailsSection
              detail={detail}
              editForm={editForm}
              onFieldChange={handleFieldChange}
              onInKindToggle={handleInKindEditToggle}
              appealsLoading={appealsLoading}
              appealError={appealError}
              appealOptions={appealOptions}
              fundsLoading={fundsLoading}
              fundError={fundError}
              fundOptions={fundOptions}
              actionBusy={actionBusy}
              loading={loading}
              intentOptions={intentOptions}
            />
          ) : (
            <section className="drawer-section">
              <div className="drawer-section-header">
                <h4>Audit</h4>
              </div>
              <div className="f-space-y-4">
                <dl className="drawer-meta drawer-meta--single">
                  <div>
                    <dt>Staging ID</dt>
                    <dd>
                      <code>{detail.id}</code>
                    </dd>
                  </div>
                  <div>
                    <dt>Processing status</dt>
                    <dd>{detail.processingStatus ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Dedupe status</dt>
                    <dd>{dedupeStatusLabel}</dd>
                  </div>
                  <div>
                    <dt>Trust posture</dt>
                    <dd>
                      {trustLabel}
                      {detail.intakeSource ? ` (${detail.intakeSource})` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>Blockers</dt>
                    <dd>
                      {diagnostics.blockers.length > 0
                        ? diagnostics.blockers.join(', ')
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>Warnings</dt>
                    <dd>
                      {diagnostics.warnings.length > 0
                        ? diagnostics.warnings.join(', ')
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>Receipt status</dt>
                    <dd>
                      {detail.receiptStatus ?? '—'}
                      {detail.receiptPolicyApplied
                        ? ` (${detail.receiptPolicyApplied})`
                        : ''}
                    </dd>
                  </div>
                </dl>

                <section>
                  <div className="drawer-section-header">
                    <h4>Raw payload</h4>
                    <button
                      type="button"
                      className="f-btn--ghost"
                      onClick={() => setShowRawPayload((prev) => !prev)}
                    >
                      {showRawPayload ? 'Hide JSON' : 'Show JSON'}
                    </button>
                  </div>
                  {showRawPayload ? (
                    detail.rawPayload ? (
                      <pre className="drawer-json">{safePrettyJson(detail.rawPayload)}</pre>
                    ) : (
                      <div className="f-state-block">Raw payload not available.</div>
                    )
                  ) : (
                    <p className="f-help-text">
                      Raw staging JSON remains hidden. Toggle to show.
                    </p>
                  )}
                </section>
              </div>
            </section>
          )}

          <DonorSearchModal
            isOpen={donorSearch.isOpen}
            onClose={donorSearch.close}
            searchTerm={donorSearch.searchTerm}
            onSearchTermChange={donorSearch.setSearchTerm}
            onSearchSubmit={(event) =>
              donorSearch.search(event, {
                firstName: detail.donorFirstName ?? undefined,
                lastName: detail.donorLastName ?? undefined,
                email: detail.donorEmail ?? undefined,
              })
            }
            searchLoading={donorSearch.loading}
            searchError={donorSearch.error}
            searchResults={donorSearch.results}
            onSelectDonor={(id) => {
              void handleAssignDonor(id);
              donorSearch.close();
            }}
            formState={{
              contactFirstName: detail.donorFirstName ?? '',
              contactLastName: detail.donorLastName ?? '',
              contactEmail: detail.donorEmail ?? '',
            }}
          />

        </>
      )}

      {shouldShowActionFooter ? (
        <ActionFooter
          left={
            <>
              <button type="button" className="f-btn--ghost" onClick={onClose}>
                Close
              </button>
            </>
          }
          right={
            <>
              {activeTab === 'details' ? (
                <button
                  type="button"
                  className="f-btn--secondary"
                  onClick={handleSaveEdits}
                  disabled={actionBusy === 'update' || loading}
                >
                  {actionBusy === 'update' ? 'Saving…' : 'Save'}
                </button>
              ) : null}
              <button
                type="button"
                className="f-btn--ghost"
                onClick={handleMarkReady}
                disabled={actionBusy === 'mark-ready' || loading}
                title="Marks this gift as reviewed and ready to process"
              >
                {actionBusy === 'mark-ready' ? 'Marking…' : 'Ready to process'}
              </button>
              <button
                type="button"
                className="f-btn--primary"
                onClick={handleProcessNow}
                disabled={actionBusy === 'process' || loading}
                title="Processes this gift immediately"
              >
                {actionBusy === 'process' ? 'Processing…' : 'Process now'}
              </button>
            </>
          }
        />
      ) : null}
    </ActionDrawer>
  );
}

function safePrettyJson(payload: string): string {
  try {
    const parsed = JSON.parse(payload);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return payload;
  }
}
