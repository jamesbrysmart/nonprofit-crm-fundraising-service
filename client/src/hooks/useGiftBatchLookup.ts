import { useEffect, useMemo, useState } from 'react';
import { fetchGiftBatchById, GiftBatchRecord } from '../api';
import { fetchGiftBatchesByIds } from '../api/giftBatches';
import { ApiError } from '../api-shared/http';

interface GiftBatchLookupResult {
  byId: Record<string, GiftBatchRecord>;
  loading: boolean;
  error: string | null;
}

const BULK_LOOKUP_CHUNK_SIZE = 60;

const chunk = <T,>(items: T[], size: number): T[][] => {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
};

const shouldFallbackToPerIdFetch = (error: unknown): boolean => {
  if (error instanceof ApiError) {
    const raw = `${error.message} ${error.statusText} ${error.rawBody ?? ''}`.toLowerCase();
    return raw.includes('filter');
  }
  if (error instanceof Error) {
    return error.message.toLowerCase().includes('filter');
  }
  return false;
};

export function useGiftBatchLookup(batchIds: string[]): GiftBatchLookupResult {
  const [byId, setById] = useState<Record<string, GiftBatchRecord>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedIds = useMemo(
    () =>
      Array.from(
        new Set(
          (batchIds ?? [])
            .map((id) => (typeof id === 'string' ? id.trim() : ''))
            .filter((id) => id.length > 0),
        ),
      ),
    [batchIds],
  );
  const normalizedIdsKey = useMemo(
    () => normalizedIds.join('\u0001'),
    [normalizedIds],
  );

  useEffect(() => {
    let cancelled = false;
    const ids = normalizedIdsKey.length > 0 ? normalizedIdsKey.split('\u0001') : [];
    const missing = ids.filter((id) => !byId[id]);
    if (missing.length === 0) {
      return;
    }

    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const records: GiftBatchRecord[] = [];
        const chunks = chunk(missing, BULK_LOOKUP_CHUNK_SIZE);
        for (const batchIds of chunks) {
          const chunkRecords = await fetchGiftBatchesByIds(batchIds);
          records.push(...chunkRecords);
        }

        if (cancelled) {
          return;
        }

        setById((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const record of records) {
            if (record?.id && !next[record.id]) {
              next[record.id] = record;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      } catch (err) {
        if (cancelled) {
          return;
        }

        if (!shouldFallbackToPerIdFetch(err)) {
          setError(err instanceof Error ? err.message : 'Failed to load gift batches.');
          return;
        }

        try {
          const results: Array<{ id: string; record: GiftBatchRecord | null }> = [];
          const fallbackChunks = chunk(missing, BULK_LOOKUP_CHUNK_SIZE);
          for (const batchIds of fallbackChunks) {
            const chunkResults = await Promise.all(
              batchIds.map(async (id) => ({
                id,
                record: await fetchGiftBatchById(id),
              })),
            );
            results.push(...chunkResults);
          }

          if (cancelled) {
            return;
          }

          setById((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const result of results) {
              if (result.record && !next[result.id]) {
                next[result.id] = result.record;
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        } catch (fallbackErr) {
          if (!cancelled) {
            setError(
              fallbackErr instanceof Error
                ? fallbackErr.message
                : 'Failed to load gift batches.',
            );
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [normalizedIdsKey, byId]);

  return { byId, loading, error };
}
