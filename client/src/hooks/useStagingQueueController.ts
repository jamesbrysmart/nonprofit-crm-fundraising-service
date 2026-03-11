import { useState, useMemo, useCallback, useEffect } from 'react';
import {
  fetchGiftBatchDonorMatchRun,
  fetchGiftBatchProcessRun,
  GiftBatchDonorMatchRunSnapshot,
  GiftBatchProcessRunSnapshot,
  processGiftStaging,
  startGiftBatchDonorMatchRun,
  startGiftBatchProcessRun,
  updateGiftStagingStatus,
} from '../api';
import { useGiftBatchLookup } from './useGiftBatchLookup';
import { GiftStagingListFetchOptions, useGiftStagingList } from './useGiftStagingList';
import { useStagingDonorHydration } from './useStagingDonorHydration';
import { GiftDrawerFocus } from '../components/gift-staging/types';
import { HIGH_VALUE_THRESHOLD, mapQueueRows, type QueueRow } from '../components/gift-staging/stagingQueueUtils';

const ACTIVE_WORK_STATUSES = ['pending', 'processing', 'ready_for_process', 'process_failed'];
const DEFAULT_SORT = 'updatedAt:desc';

export const STAGING_QUEUE_COLUMN_OPTIONS: Array<{
  key: string;
  label: string;
  required?: boolean;
}> = [
  { key: 'donor', label: 'Donor' },
  { key: 'amount', label: 'Amount' },
  { key: 'giftDate', label: 'Gift date' },
  { key: 'eligibility', label: 'State / next step' },
  { key: 'source', label: 'Context' },
  { key: 'actions', label: 'Actions', required: true },
];

export const STAGING_QUEUE_DEFAULT_VISIBLE_COLUMNS = STAGING_QUEUE_COLUMN_OPTIONS.map(
  (column) => column.key,
);
export const STAGING_QUEUE_SORT_OPTIONS = [
  { value: 'updatedAt:desc', label: 'Updated (newest)' },
  { value: 'updatedAt:asc', label: 'Updated (oldest)' },
  { value: 'giftDate:desc', label: 'Gift date (newest)' },
  { value: 'giftDate:asc', label: 'Gift date (oldest)' },
  { value: 'amount.amountMicros:desc', label: 'Amount (high -> low)' },
  { value: 'amount.amountMicros:asc', label: 'Amount (low -> high)' },
];

const COLUMN_STORAGE_KEY = 'fundraising-gift-staging-columns-v3';

type ProcessingState = 'mark-ready' | 'process';

type StatusSummary = {
  total: number;
  needsAttention: number;
  ready: number;
  processFailed: number;
  processed: number;
};

type BatchDiagnosticsSummary = {
  blockers: Array<{ label: string; count: number }>;
  warnings: Array<{ label: string; count: number }>;
  lowIdentityCount: number;
  total: number;
} | null;

export function useStagingQueueController() {
  const [activeFilters, setActiveFilters] = useState<GiftStagingListFetchOptions>({
    sort: DEFAULT_SORT,
  });
  const [includeProcessed, setIncludeProcessed] = useState(false);
  const requestFilters = useMemo(
    () => ({
      ...activeFilters,
      statuses: includeProcessed ? undefined : ACTIVE_WORK_STATUSES,
    }),
    [activeFilters, includeProcessed],
  );
  const { items, loading, isRefreshing, error, refresh } = useGiftStagingList(requestFilters);
  const [selectedStagingId, setSelectedStagingId] = useState<string | null>(null);
  const [drawerFocus, setDrawerFocus] = useState<GiftDrawerFocus>('overview');
  const [processingIds, setProcessingIds] = useState<Record<string, ProcessingState>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [showDuplicatesOnly, setShowDuplicatesOnly] = useState(false);
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [highValueOnly, setHighValueOnly] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [visibleColumns, setVisibleColumns] = useState<string[]>(
    STAGING_QUEUE_DEFAULT_VISIBLE_COLUMNS,
  );
  const [batchInboxOpen, setBatchInboxOpen] = useState(false);
  const [batchDonorMatchRun, setBatchDonorMatchRun] =
    useState<GiftBatchDonorMatchRunSnapshot | null>(null);
  const [batchProcessRun, setBatchProcessRun] = useState<GiftBatchProcessRunSnapshot | null>(
    null,
  );
  const [startingDonorMatchRun, setStartingDonorMatchRun] = useState(false);
  const [startingBatchRun, setStartingBatchRun] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const openDrawer = useCallback((stagingId: string, focus: GiftDrawerFocus = 'overview') => {
    setSelectedStagingId(stagingId);
    setDrawerFocus(focus);
  }, []);

  const closeDrawer = useCallback(() => {
    setSelectedStagingId(null);
  }, []);

  const applyFilter = useCallback((updates: GiftStagingListFetchOptions) => {
    setActiveFilters((prev) => ({
      ...prev,
      ...updates,
    }));
  }, []);

  const clearFilterKey = useCallback((key: keyof GiftStagingListFetchOptions) => {
    setActiveFilters((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const toggleDuplicatesFilter = useCallback(() => {
    setShowDuplicatesOnly((prev) => !prev);
  }, []);

  const toggleHighValueFilter = useCallback(() => {
    setHighValueOnly((prev) => {
      const next = !prev;
      if (next) {
        applyFilter({
          minAmountMinor: HIGH_VALUE_THRESHOLD,
        });
      } else {
        clearFilterKey('minAmountMinor');
      }
      return next;
    });
  }, [applyFilter, clearFilterKey]);

  const activeIntakeSources = activeFilters.intakeSources ?? [];
  const hasActiveFilters =
    includeProcessed ||
    Boolean(activeBatchId) ||
    activeIntakeSources.length > 0 ||
    showDuplicatesOnly ||
    highValueOnly ||
    Boolean(activeFilters.search);

  const handleSelectIntakeSource = useCallback(
    (source: string) => {
      if (activeIntakeSources.includes(source)) {
        clearFilterKey('intakeSources');
      } else {
        applyFilter({ intakeSources: [source] });
      }
    },
    [activeIntakeSources, applyFilter, clearFilterKey],
  );

  const handleSelectBatch = useCallback(
    (batchId: string) => {
      setActiveBatchId((current) => {
        const next = current === batchId ? null : batchId;
        if (next) {
          applyFilter({ giftBatchId: next });
        } else {
          clearFilterKey('giftBatchId');
        }
        return next;
      });
    },
    [applyFilter, clearFilterKey],
  );

  const handleExitBatchScope = useCallback(() => {
    setActiveBatchId(null);
    clearFilterKey('giftBatchId');
  }, [clearFilterKey]);

  const handleClearFilters = useCallback(() => {
    if (activeFilters.intakeSources) {
      clearFilterKey('intakeSources');
    }
    if (activeFilters.search) {
      clearFilterKey('search');
    }
    if (activeFilters.sort) {
      clearFilterKey('sort');
    }
    if (typeof activeFilters.giftBatchId === 'string') {
      clearFilterKey('giftBatchId');
    }
    if (typeof activeFilters.minAmountMinor === 'number') {
      clearFilterKey('minAmountMinor');
    }
    setIncludeProcessed(false);
    setActiveBatchId(null);
    setShowDuplicatesOnly(false);
    setHighValueOnly(false);
    setSearchValue('');
  }, [activeFilters, clearFilterKey]);

  const derivedRows = useMemo(() => mapQueueRows(items), [items]);
  const batchIds = useMemo(
    () =>
      derivedRows
        .map((row) => row.giftBatchId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    [derivedRows],
  );
  const { byId: batchLookup } = useGiftBatchLookup(batchIds);
  const batchLabelById = useMemo(() => {
    const map: Record<string, string> = {};
    Object.values(batchLookup).forEach((batch) => {
      if (batch.id) {
        map[batch.id] = batch.name ?? batch.id;
      }
    });
    return map;
  }, [batchLookup]);
  const labeledRows = useMemo(
    () =>
      derivedRows.map((row) => ({
        ...row,
        giftBatchLabel: row.giftBatchId
          ? batchLabelById[row.giftBatchId] ?? row.giftBatchId
          : undefined,
      })),
    [derivedRows, batchLabelById],
  );

  useEffect(() => {
    const stored =
      typeof window !== 'undefined' ? window.localStorage.getItem(COLUMN_STORAGE_KEY) : null;
    if (!stored) {
      return;
    }
    try {
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) {
        return;
      }
      const validKeys = parsed.filter(
        (key) =>
          typeof key === 'string' &&
          STAGING_QUEUE_COLUMN_OPTIONS.some((option) => option.key === key),
      );
      const requiredKeys = STAGING_QUEUE_COLUMN_OPTIONS.filter((option) => option.required).map(
        (option) => option.key,
      );
      const merged = Array.from(new Set([...validKeys, ...requiredKeys]));
      if (merged.length > 0) {
        setVisibleColumns(merged);
      }
    } catch {
      // ignore invalid stored state
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    window.localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(visibleColumns));
  }, [visibleColumns]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const trimmed = searchValue.trim();
      if (trimmed.length > 0) {
        applyFilter({ search: trimmed });
      } else {
        clearFilterKey('search');
      }
    }, 350);
    return () => window.clearTimeout(handle);
  }, [searchValue, applyFilter, clearFilterKey]);

  const sortValue = activeFilters.sort ?? DEFAULT_SORT;

  const filteredRows = useMemo(() => {
    let rows = labeledRows;
    if (activeBatchId) {
      rows = rows.filter((row) => row.giftBatchId === activeBatchId);
    }
    if (showDuplicatesOnly) {
      rows = rows.filter(
        (row) => row.dedupeStatusMeta.label !== 'Auto-matched' || row.hasGiftDuplicate,
      );
    }
    if (highValueOnly) {
      rows = rows.filter((row) => row.isHighValue);
    }
    return rows;
  }, [labeledRows, activeBatchId, showDuplicatesOnly, highValueOnly]);

  const statusSummary = useMemo<StatusSummary>(() => {
    let needsAttention = 0;
    let ready = 0;
    let processFailed = 0;
    let processed = 0;

    filteredRows.forEach((row) => {
      const processingStatus = row.processingStatus ?? 'pending';
      if (processingStatus === 'process_failed') {
        processFailed += 1;
      } else if (processingStatus === 'processed') {
        processed += 1;
      } else if (processingStatus === 'ready_for_process') {
        ready += 1;
      } else {
        needsAttention += 1;
      }
    });

    return {
      total: filteredRows.length,
      needsAttention,
      ready,
      processFailed,
      processed,
    };
  }, [filteredRows]);

  useEffect(() => {
    setPage(1);
  }, [
    activeBatchId,
    showDuplicatesOnly,
    highValueOnly,
    activeFilters.search,
    activeFilters.sort,
    activeIntakeSources.join('|'),
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredRows.slice(startIndex, startIndex + pageSize);
  }, [filteredRows, currentPage, pageSize]);
  const linkedDonorIds = useMemo(
    () =>
      Array.from(
        new Set(
          pagedRows
            .map((row) => row.donorId)
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
        ),
      ),
    [pagedRows],
  );
  const { candidates: hydratedLinkedDonors } = useStagingDonorHydration(linkedDonorIds);
  const linkedDonorSummaryById = useMemo(() => {
    const map: Record<string, string> = {};
    hydratedLinkedDonors.forEach((donor) => {
      const summary = donor.email ? `${donor.displayName} · <${donor.email}>` : donor.displayName;
      map[donor.id] = summary;
    });
    return map;
  }, [hydratedLinkedDonors]);
  const displayRows = useMemo<QueueRow[]>(
    () =>
      pagedRows.map((row) => {
        if (!row.donorId) {
          return row;
        }
        const donorSummary = linkedDonorSummaryById[row.donorId];
        if (!donorSummary) {
          return {
            ...row,
            donorSummary: 'Linked donor',
          };
        }
        return {
          ...row,
          donorSummary,
        };
      }),
    [pagedRows, linkedDonorSummaryById],
  );

  useEffect(() => {
    if (activeBatchId && !labeledRows.some((row) => row.giftBatchId === activeBatchId)) {
      setActiveBatchId(null);
    }
  }, [labeledRows, activeBatchId]);

  useEffect(() => {
    if (activeBatchId) {
      setBatchInboxOpen(false);
    }
  }, [activeBatchId]);

  const toggleColumn = useCallback((key: string) => {
    const column = STAGING_QUEUE_COLUMN_OPTIONS.find((option) => option.key === key);
    if (!column || column.required) {
      return;
    }
    setVisibleColumns((prev) => {
      if (prev.includes(key)) {
        return prev.filter((value) => value !== key);
      }
      return [...prev, key];
    });
  }, []);

  const intakeSummary = useMemo(() => {
    const counts = new Map<string, number>();
    labeledRows.forEach((row) => {
      const key =
        row.intakeSource?.trim() && row.intakeSource.length > 0 ? row.intakeSource : 'Unknown source';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  }, [labeledRows]);

  const batchSummary = useMemo(() => {
    const counts = new Map<string, number>();
    labeledRows.forEach((row) => {
      if (row.giftBatchId) {
        counts.set(row.giftBatchId, (counts.get(row.giftBatchId) ?? 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .map(([id, count]) => ({
        id,
        label: batchLabelById[id] ?? id,
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [labeledRows, batchLabelById]);
  const activeBatchLabel = useMemo(() => {
    if (!activeBatchId) {
      return null;
    }
    return batchLabelById[activeBatchId] ?? activeBatchId;
  }, [activeBatchId, batchLabelById]);

  const batchDiagnosticsSummary = useMemo<BatchDiagnosticsSummary>(() => {
    if (!activeBatchId) {
      return null;
    }
    const batchRows = labeledRows.filter((row) => row.giftBatchId === activeBatchId);
    if (batchRows.length === 0) {
      return null;
    }

    const tally = (values: string[]) => {
      const counts = new Map<string, number>();
      values.forEach((value) => {
        counts.set(value, (counts.get(value) ?? 0) + 1);
      });
      return Array.from(counts.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count);
    };

    const blockers = tally(batchRows.flatMap((row) => row.blockerLabels ?? []));
    const warnings = tally(batchRows.flatMap((row) => row.warningLabels ?? []));
    const lowIdentityCount = batchRows.filter((row) => row.isLowIdentityConfidence).length;

    return {
      blockers: blockers.slice(0, 3),
      warnings: warnings.slice(0, 3),
      lowIdentityCount,
      total: batchRows.length,
    };
  }, [labeledRows, activeBatchId]);

  const activeBatchNeedsDonorMatchCount = useMemo(() => {
    if (!activeBatchId) {
      return 0;
    }
    return labeledRows.filter(
      (row) =>
        row.giftBatchId === activeBatchId && (!row.donorId || row.dedupeStatus === 'needs_review'),
    ).length;
  }, [labeledRows, activeBatchId]);

  const markReady = useCallback(
    async (stagingId: string) => {
      setProcessingIds((prev) => ({ ...prev, [stagingId]: 'mark-ready' }));
      setActionError(null);
      try {
        await updateGiftStagingStatus(stagingId, {
          processingStatus: 'ready_for_process',
          validationStatus: 'passed',
        });
        await refresh();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to mark staging record ready.';
        setActionError(message);
      } finally {
        setProcessingIds((prev) => {
          const next = { ...prev };
          delete next[stagingId];
          return next;
        });
      }
    },
    [refresh],
  );

  const processNow = useCallback(
    async (stagingId: string) => {
      setProcessingIds((prev) => ({ ...prev, [stagingId]: 'process' }));
      setActionError(null);
      try {
        const response = await processGiftStaging(stagingId);
        if (response.status !== 'processed') {
          const summary =
            response.status === 'deferred'
              ? `Processing deferred (${response.reason ?? 'not ready'})`
              : `Processing failed (${response.error ?? 'unknown error'})`;
          setActionError(summary);
        }
        await refresh();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to process staging record.';
        setActionError(message);
      } finally {
        setProcessingIds((prev) => {
          const next = { ...prev };
          delete next[stagingId];
          return next;
        });
      }
    },
    [refresh],
  );

  const retryProcessing = useCallback(
    async (stagingId: string) => {
      await markReady(stagingId);
      await processNow(stagingId);
    },
    [markReady, processNow],
  );

  const isDonorMatchRunInFlight =
    batchDonorMatchRun?.status === 'queued' || batchDonorMatchRun?.status === 'running';
  const isBatchRunInFlight =
    batchProcessRun?.status === 'queued' || batchProcessRun?.status === 'running';

  useEffect(() => {
    if (!activeBatchId) {
      setBatchDonorMatchRun(null);
      return;
    }
    if (batchDonorMatchRun && batchDonorMatchRun.batchId !== activeBatchId) {
      setBatchDonorMatchRun(null);
    }
  }, [activeBatchId, batchDonorMatchRun]);

  useEffect(() => {
    if (!activeBatchId) {
      setBatchProcessRun(null);
      return;
    }
    if (batchProcessRun && batchProcessRun.batchId !== activeBatchId) {
      setBatchProcessRun(null);
    }
  }, [activeBatchId, batchProcessRun]);

  const runActiveBatchDonorMatch = useCallback(async () => {
    if (!activeBatchId) {
      return;
    }
    setActionError(null);
    setStartingDonorMatchRun(true);
    try {
      const run = await startGiftBatchDonorMatchRun(activeBatchId);
      setBatchDonorMatchRun(run);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to start donor match run.');
    } finally {
      setStartingDonorMatchRun(false);
    }
  }, [activeBatchId]);

  const processActiveBatch = useCallback(async () => {
    if (!activeBatchId) {
      return;
    }
    setActionError(null);
    setStartingBatchRun(true);
    try {
      const run = await startGiftBatchProcessRun(activeBatchId);
      setBatchProcessRun(run);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to start batch processing run.');
    } finally {
      setStartingBatchRun(false);
    }
  }, [activeBatchId]);

  const handleMissingRun = useCallback(async () => {
    setBatchProcessRun(null);
    setActionError('Batch processing run was interrupted. You can resume the batch.');
    await refresh();
  }, [refresh]);

  const handleMissingDonorMatchRun = useCallback(async () => {
    setBatchDonorMatchRun(null);
    setActionError('Donor match run was interrupted. You can run it again.');
    await refresh();
  }, [refresh]);

  useEffect(() => {
    if (!batchDonorMatchRun || !activeBatchId) {
      return;
    }
    if (batchDonorMatchRun.batchId !== activeBatchId) {
      return;
    }
    if (batchDonorMatchRun.status !== 'queued' && batchDonorMatchRun.status !== 'running') {
      return;
    }

    let cancelled = false;
    const handle = window.setTimeout(() => {
      void (async () => {
        try {
          const latest = await fetchGiftBatchDonorMatchRun(activeBatchId, batchDonorMatchRun.runId);
          if (!cancelled) {
            setBatchDonorMatchRun(latest);
            if (latest.status === 'completed' || latest.status === 'completed_with_errors') {
              await refresh();
            }
          }
        } catch (err) {
          if (!cancelled) {
            const message =
              err instanceof Error ? err.message : 'Failed to refresh donor match status.';
            if (message.toLowerCase().includes('not found')) {
              await handleMissingDonorMatchRun();
            } else {
              setActionError(message);
            }
          }
        }
      })();
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [batchDonorMatchRun, activeBatchId, refresh, handleMissingDonorMatchRun]);

  useEffect(() => {
    if (!batchProcessRun || !activeBatchId) {
      return;
    }
    if (batchProcessRun.batchId !== activeBatchId) {
      return;
    }
    if (batchProcessRun.status !== 'queued' && batchProcessRun.status !== 'running') {
      return;
    }

    let cancelled = false;
    const handle = window.setTimeout(() => {
      void (async () => {
        try {
          const latest = await fetchGiftBatchProcessRun(activeBatchId, batchProcessRun.runId);
          if (!cancelled) {
            setBatchProcessRun(latest);
            if (latest.status === 'completed' || latest.status === 'completed_with_errors') {
              await refresh();
            }
          }
        } catch (err) {
          if (!cancelled) {
            const message =
              err instanceof Error ? err.message : 'Failed to refresh batch processing status.';
            if (message.toLowerCase().includes('not found')) {
              await handleMissingRun();
            } else {
              setActionError(message);
            }
          }
        }
      })();
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [batchProcessRun, activeBatchId, refresh, handleMissingRun]);

  return {
    loading,
    isRefreshing,
    error,
    refresh,
    selectedStagingId,
    drawerFocus,
    processingIds,
    closeDrawer,
    openDrawer,
    statusSummary,
    searchValue,
    setSearchValue,
    sortValue,
    applyFilter,
    visibleColumns,
    toggleColumn,
    intakeSummary,
    batchSummary,
    batchDiagnosticsSummary,
    activeIntakeSources,
    activeBatchId,
    batchInboxOpen,
    setBatchInboxOpen,
    hasActiveFilters,
    actionError,
    showDuplicatesOnly,
    highValueOnly,
    includeProcessed,
    setIncludeProcessed,
    activeBatchLabel,
    activeBatchNeedsDonorMatchCount,
    batchDonorMatchRun,
    batchDonorMatchBusy: startingDonorMatchRun || Boolean(isDonorMatchRunInFlight),
    batchProcessRun,
    batchProcessBusy: startingBatchRun || Boolean(isBatchRunInFlight),
    handleClearFilters,
    handleSelectIntakeSource,
    handleSelectBatch,
    toggleDuplicatesFilter,
    toggleHighValueFilter,
    handleExitBatchScope,
    runActiveBatchDonorMatch,
    processActiveBatch,
    displayRows,
    markReady,
    processNow,
    retryProcessing,
    currentPage,
    pageSize,
    setPage,
    setPageSize,
    filteredRowsCount: filteredRows.length,
  };
}
