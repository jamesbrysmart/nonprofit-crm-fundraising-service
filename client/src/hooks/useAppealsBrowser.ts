import { useEffect, useMemo, useState } from 'react';
import { AppealRecord, fetchAppeals } from '../api';

export type AppealFilter = 'all' | 'live' | 'needs-attention' | 'goal-reached';
export type AppealSort = 'name-asc' | 'raised-desc' | 'last-gift-desc';

export const APPEAL_SORT_OPTIONS: Array<{ value: AppealSort; label: string }> = [
  { value: 'name-asc', label: 'Name (A-Z)' },
  { value: 'raised-desc', label: 'Raised (high to low)' },
  { value: 'last-gift-desc', label: 'Last gift (newest)' },
];

type AppealHealth = { tone: 'default' | 'success' | 'warning' | 'danger' };

interface UseAppealsBrowserConfig {
  getAppealHealth(appeal: AppealRecord): AppealHealth;
  getGoalProgress(appeal?: AppealRecord | null): number | null;
  getAppealLifecycle(appeal: AppealRecord): 'upcoming' | 'live' | 'ended' | 'open';
}

const sumValues = (
  records: AppealRecord[],
  selector: (record: AppealRecord) => number | null | undefined,
): number =>
  records.reduce((total, record) => total + (selector(record) ?? 0), 0);

const getDateTimestamp = (value?: string | null): number => {
  if (!value) {
    return 0;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
};

export function useAppealsBrowser({
  getAppealHealth,
  getGoalProgress,
  getAppealLifecycle,
}: UseAppealsBrowserConfig) {
  const [appeals, setAppeals] = useState<AppealRecord[]>([]);
  const [appealsLoading, setAppealsLoading] = useState(true);
  const [appealsError, setAppealsError] = useState<string | null>(null);
  const [selectedAppealId, setSelectedAppealId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AppealFilter>('all');
  const [sort, setSort] = useState<AppealSort>('name-asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const refreshAppeals = async () => {
    setAppealsLoading(true);
    setAppealsError(null);
    try {
      const records = await fetchAppeals({ limit: 100, sort: 'name:asc' });
      setAppeals(records);
      setSelectedAppealId((current) => {
        if (current && records.some((appeal) => appeal.id === current)) {
          return current;
        }
        return records[0]?.id ?? null;
      });
    } catch (error) {
      setAppealsError(error instanceof Error ? error.message : 'Failed to load appeals.');
    } finally {
      setAppealsLoading(false);
    }
  };

  useEffect(() => {
    void refreshAppeals();
  }, []);

  const filteredAppeals = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return appeals.filter((appeal) => {
      const health = getAppealHealth(appeal);
      const progress = getGoalProgress(appeal);
      const lifecycle = getAppealLifecycle(appeal);

      if (filter === 'live' && lifecycle !== 'live') {
        return false;
      }
      if (filter === 'needs-attention' && !['warning', 'danger'].includes(health.tone)) {
        return false;
      }
      if (filter === 'goal-reached' && !(progress !== null && progress >= 1)) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      const haystack = [appeal.name, appeal.description, appeal.appealType]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalizedSearch);
    });
  }, [appeals, filter, getAppealHealth, getAppealLifecycle, getGoalProgress, search]);

  const sortedAppeals = useMemo(() => {
    const next = [...filteredAppeals];

    if (sort === 'raised-desc') {
      next.sort((left, right) => (right.raisedAmount?.value ?? 0) - (left.raisedAmount?.value ?? 0));
      return next;
    }

    if (sort === 'last-gift-desc') {
      next.sort((left, right) => getDateTimestamp(right.lastGiftAt) - getDateTimestamp(left.lastGiftAt));
      return next;
    }

    next.sort((left, right) => (left.name ?? '').localeCompare(right.name ?? ''));
    return next;
  }, [filteredAppeals, sort]);

  useEffect(() => {
    setPage(1);
  }, [filter, search, sort, pageSize]);

  const totalPages = Math.max(1, Math.ceil(sortedAppeals.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedAppeals = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return sortedAppeals.slice(startIndex, startIndex + pageSize);
  }, [sortedAppeals, currentPage, pageSize]);

  useEffect(() => {
    if (sortedAppeals.length === 0) {
      return;
    }
    if (!sortedAppeals.some((appeal) => appeal.id === selectedAppealId)) {
      setSelectedAppealId(sortedAppeals[0]?.id ?? null);
    }
  }, [sortedAppeals, selectedAppealId]);

  const selectedAppealRecord = useMemo(
    () => appeals.find((appeal) => appeal.id === selectedAppealId) ?? null,
    [appeals, selectedAppealId],
  );

  const activeFilterChips = [
    ...(filter !== 'all'
      ? [
          {
            id: 'filter',
            label:
              filter === 'live'
                ? 'Filter: Live'
                : filter === 'needs-attention'
                  ? 'Filter: Needs attention'
                  : 'Filter: Goal reached',
            onClear: () => setFilter('all'),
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
    ...(sort !== 'name-asc'
      ? [
          {
            id: 'sort',
            label: `Sort: ${APPEAL_SORT_OPTIONS.find((option) => option.value === sort)?.label ?? sort}`,
            onClear: () => setSort('name-asc'),
          },
        ]
      : []),
  ];

  const totalRaised = sumValues(sortedAppeals, (appeal) => appeal.raisedAmount?.value);
  const totalGifts = sumValues(sortedAppeals, (appeal) => appeal.giftCount);
  const liveCount = sortedAppeals.filter((appeal) => getAppealLifecycle(appeal) === 'live').length;
  const attentionCount = appeals.filter((appeal) =>
    ['warning', 'danger'].includes(getAppealHealth(appeal).tone),
  ).length;
  const goalReachedCount = appeals.filter((appeal) => {
    const progress = getGoalProgress(appeal);
    return progress !== null && progress >= 1;
  }).length;

  return {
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
    hasActiveFilters: activeFilterChips.length > 0,
    totalRaised,
    totalGifts,
    liveCount,
    attentionCount,
    goalReachedCount,
    refreshAppeals,
  };
}
