import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchFunds, type FundRecord } from '../api/funds';

interface UseFundOptionsConfig {
  limit?: number;
  sort?: string;
  autoLoad?: boolean;
}

interface UseFundOptionsResult {
  options: FundRecord[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const defaultConfig: UseFundOptionsConfig = {
  limit: 100,
  sort: 'name:asc',
  autoLoad: true,
};

export const useFundOptions = (
  config: UseFundOptionsConfig = {},
): UseFundOptionsResult => {
  const mergedConfig = { ...defaultConfig, ...config };
  const [options, setOptions] = useState<FundRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!isMountedRef.current) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const records = await fetchFunds({
        limit: mergedConfig.limit,
        sort: mergedConfig.sort,
      });
      if (isMountedRef.current) {
        setOptions(records);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to load funds.');
        setOptions([]);
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [mergedConfig.limit, mergedConfig.sort]);

  useEffect(() => {
    if (!mergedConfig.autoLoad) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const records = await fetchFunds({
          limit: mergedConfig.limit,
          sort: mergedConfig.sort,
        });
        if (!cancelled) {
          setOptions(records);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load funds.');
          setOptions([]);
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
  }, [mergedConfig.autoLoad, mergedConfig.limit, mergedConfig.sort]);

  return {
    options,
    loading,
    error,
    refresh,
  };
};
