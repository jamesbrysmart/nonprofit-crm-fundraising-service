import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchRecurringAgreements, RecurringAgreementListItem } from '../api';

export type AgreementFilter = 'all' | 'overdue' | 'paused' | 'delinquent';
export type AgreementSort = 'next-expected-asc' | 'amount-desc' | 'status-asc';

export const RECURRING_SORT_OPTIONS: Array<{ value: AgreementSort; label: string }> = [
  { value: 'next-expected-asc', label: 'Next expected (soonest first)' },
  { value: 'amount-desc', label: 'Amount (high to low)' },
  { value: 'status-asc', label: 'Status (A-Z)' },
];

export function isPausedAgreement(agreement: RecurringAgreementListItem): boolean {
  const status = (agreement.status ?? '').toLowerCase();
  return status === 'paused' || status === 'canceled';
}

export function isDelinquentAgreement(agreement: RecurringAgreementListItem): boolean {
  return (agreement.status ?? '').toLowerCase() === 'delinquent';
}

export function getDayDelta(value?: string): number | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((startOfTarget.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));
}

export function isOverdueAgreement(agreement: RecurringAgreementListItem): boolean {
  const dayDelta = getDayDelta(agreement.nextExpectedAt);
  return dayDelta !== null && dayDelta < 0 && (agreement.status ?? '').toLowerCase() === 'active';
}

export function useRecurringAgreementBrowser() {
  const [agreements, setAgreements] = useState<RecurringAgreementListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<AgreementFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<AgreementSort>('next-expected-asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedAgreementId, setSelectedAgreementId] = useState<string | null>(null);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    if (mode === 'refresh') {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const records = await fetchRecurringAgreements({ limit: 50 });
      setAgreements(records);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load agreements.';
      setError(message);
      setAgreements([]);
    } finally {
      if (mode === 'refresh') {
        setIsRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const summary = useMemo(() => {
    let overdue = 0;
    let paused = 0;
    let delinquent = 0;
    agreements.forEach((agreement) => {
      if (isOverdueAgreement(agreement)) {
        overdue += 1;
      }
      if (isPausedAgreement(agreement)) {
        paused += 1;
      }
      if (isDelinquentAgreement(agreement)) {
        delinquent += 1;
      }
    });
    return {
      total: agreements.length,
      overdue,
      paused,
      delinquent,
      active: agreements.length - paused - delinquent,
    };
  }, [agreements]);

  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    let rows = agreements;

    if (activeFilter === 'overdue') {
      rows = rows.filter((agreement) => isOverdueAgreement(agreement));
    } else if (activeFilter === 'paused') {
      rows = rows.filter((agreement) => isPausedAgreement(agreement));
    } else if (activeFilter === 'delinquent') {
      rows = rows.filter((agreement) => isDelinquentAgreement(agreement));
    }

    if (normalizedSearch.length > 0) {
      rows = rows.filter((agreement) =>
        [
          agreement.id,
          agreement.contactId,
          agreement.provider,
          agreement.providerAgreementId,
          agreement.providerPaymentMethodId,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(normalizedSearch),
      );
    }

    const next = [...rows];
    if (sort === 'amount-desc') {
      next.sort((left, right) => (right.amountMicros ?? 0) - (left.amountMicros ?? 0));
      return next;
    }
    if (sort === 'status-asc') {
      next.sort((left, right) => (left.status ?? '').localeCompare(right.status ?? ''));
      return next;
    }
    next.sort((left, right) => {
      const leftDelta = getDayDelta(left.nextExpectedAt);
      const rightDelta = getDayDelta(right.nextExpectedAt);
      const leftValue = leftDelta === null ? Number.POSITIVE_INFINITY : leftDelta;
      const rightValue = rightDelta === null ? Number.POSITIVE_INFINITY : rightDelta;
      return leftValue - rightValue;
    });
    return next;
  }, [agreements, activeFilter, search, sort]);

  useEffect(() => {
    setPage(1);
  }, [activeFilter, search, sort, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredRows.slice(startIndex, startIndex + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  const selectedAgreement = useMemo(
    () => agreements.find((agreement) => agreement.id === selectedAgreementId) ?? null,
    [agreements, selectedAgreementId],
  );

  useEffect(() => {
    if (selectedAgreementId && !agreements.some((agreement) => agreement.id === selectedAgreementId)) {
      setSelectedAgreementId(null);
    }
  }, [agreements, selectedAgreementId]);

  const activeFilterChips = [
    ...(activeFilter !== 'all'
      ? [
          {
            id: 'filter',
            label:
              activeFilter === 'overdue'
                ? 'Filter: Overdue'
                : activeFilter === 'paused'
                  ? 'Filter: Paused/canceled'
                  : 'Filter: Delinquent',
            onClear: () => setActiveFilter('all' as AgreementFilter),
          },
        ]
      : []),
    ...(search.trim().length > 0
      ? [
          {
            id: 'search',
            label: `Search: "${search.trim()}"`,
            onClear: () => setSearch(''),
          },
        ]
      : []),
    ...(sort !== 'next-expected-asc'
      ? [
          {
            id: 'sort',
            label: `Sort: ${RECURRING_SORT_OPTIONS.find((option) => option.value === sort)?.label ?? sort}`,
            onClear: () => setSort('next-expected-asc'),
          },
        ]
      : []),
  ];

  return {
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
    selectedAgreementId,
    setSelectedAgreementId,
    load,
    summary,
    filteredRows,
    pagedRows,
    activeFilterChips,
    hasActiveFilters: activeFilterChips.length > 0,
  };
}
