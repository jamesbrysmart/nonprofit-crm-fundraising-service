import { useEffect, useMemo, useState } from 'react';
import { fetchSolicitationSnapshots, SolicitationSnapshotRecord } from '../api';

const getSnapshotTimestamp = (value?: string | null): number => {
  if (!value) {
    return 0;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
};

export function useAppealSnapshots(appealId: string | null) {
  const [snapshots, setSnapshots] = useState<SolicitationSnapshotRecord[]>([]);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotFetchError, setSnapshotFetchError] = useState<string | null>(null);

  const loadSnapshots = async (nextAppealId: string) => {
    setSnapshotLoading(true);
    setSnapshotFetchError(null);
    try {
      const records = await fetchSolicitationSnapshots(nextAppealId);
      setSnapshots(records);
    } catch (error) {
      setSnapshotFetchError(
        error instanceof Error ? error.message : 'Failed to load solicitation snapshots.',
      );
      setSnapshots([]);
    } finally {
      setSnapshotLoading(false);
    }
  };

  useEffect(() => {
    if (!appealId) {
      setSnapshots([]);
      return;
    }
    void loadSnapshots(appealId);
  }, [appealId]);

  const filteredSnapshots = useMemo(() => {
    if (!appealId) {
      return [];
    }
    return [...snapshots]
      .filter(
        (snapshot) => typeof snapshot.appealId !== 'string' || snapshot.appealId === appealId,
      )
      .sort((left, right) => getSnapshotTimestamp(right.capturedAt) - getSnapshotTimestamp(left.capturedAt));
  }, [appealId, snapshots]);

  return {
    filteredSnapshots,
    latestSnapshot: filteredSnapshots[0] ?? null,
    snapshotLoading,
    snapshotFetchError,
    loadSnapshots,
  };
}
