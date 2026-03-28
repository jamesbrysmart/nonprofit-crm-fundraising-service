import { useCallback, useEffect, useState } from 'react';
import {
  fetchCurrentGiftAidClaimBatch,
  fetchGifts,
  GiftAidClaimBatchRecord,
  GiftRecord,
  submitGiftAidClaimBatch,
  updateGift,
} from '../api';

type UseGiftAidClaimWorkspaceResult = {
  currentBatch: GiftAidClaimBatchRecord | null;
  claimGifts: GiftRecord[];
  needsReviewGifts: GiftRecord[];
  loading: boolean;
  error: string | null;
  refreshing: boolean;
  submitBusy: boolean;
  submitError: string | null;
  submitNotice: string | null;
  removeBusyGiftId: string | null;
  removeError: string | null;
  removeNotice: string | null;
  refresh(): Promise<void>;
  submitCurrentClaim(): Promise<void>;
  removeGiftFromClaim(giftId: string): Promise<boolean>;
};

export function useGiftAidClaimWorkspace(): UseGiftAidClaimWorkspaceResult {
  const [currentBatch, setCurrentBatch] = useState<GiftAidClaimBatchRecord | null>(null);
  const [claimGifts, setClaimGifts] = useState<GiftRecord[]>([]);
  const [needsReviewGifts, setNeedsReviewGifts] = useState<GiftRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [removeBusyGiftId, setRemoveBusyGiftId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removeNotice, setRemoveNotice] = useState<string | null>(null);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    if (mode === 'refresh') {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError(null);

    try {
      const batchResponse = await fetchCurrentGiftAidClaimBatch();
      const batch = batchResponse.data.giftAidClaimBatch;
      setCurrentBatch(batch);
      const [draftGiftRecords, reviewGiftRecords] = await Promise.all([
        batch?.id
          ? fetchGifts({
              giftAidClaimBatchId: batch.id,
              limit: 200,
              sort: 'giftDate:desc',
            })
          : Promise.resolve([]),
        fetchGifts({
          giftAidStatus: 'needs_review',
          limit: 200,
          sort: 'giftDate:desc',
        }),
      ]);

      setClaimGifts(draftGiftRecords);
      setNeedsReviewGifts(
        reviewGiftRecords.filter((gift) => {
          if (!gift.giftAidClaimBatchId) {
            return true;
          }
          return batch?.id ? gift.giftAidClaimBatchId !== batch.id : false;
        }),
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to load the current Gift Aid claim.';
      setError(message);
      setCurrentBatch(null);
      setClaimGifts([]);
      setNeedsReviewGifts([]);
    } finally {
      if (mode === 'refresh') {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const refresh = useCallback(async () => {
    await load('refresh');
  }, [load]);

  const submitCurrentClaim = useCallback(async () => {
    if (!currentBatch?.id) {
      return;
    }

    setSubmitBusy(true);
    setSubmitError(null);
    setSubmitNotice(null);

    try {
      const response = await submitGiftAidClaimBatch(currentBatch.id);
      const submittedBatch = response.data.submittedBatch;
      const nextDraftBatch = response.data.nextDraftBatch;

      setCurrentBatch(nextDraftBatch);
      setSubmitNotice(
        `Submitted claim ${submittedBatch.id}. A new draft claim is now ready.`,
      );

      const [nextClaimGifts, nextReviewGifts] = await Promise.all([
        nextDraftBatch?.id
          ? fetchGifts({
              giftAidClaimBatchId: nextDraftBatch.id,
              limit: 200,
              sort: 'giftDate:desc',
            })
          : Promise.resolve([]),
        fetchGifts({
          giftAidStatus: 'needs_review',
          limit: 200,
          sort: 'giftDate:desc',
        }),
      ]);

      setClaimGifts(nextClaimGifts);
      setNeedsReviewGifts(
        nextReviewGifts.filter((gift) => {
          if (!gift.giftAidClaimBatchId) {
            return true;
          }
          return nextDraftBatch?.id ? gift.giftAidClaimBatchId !== nextDraftBatch.id : false;
        }),
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to submit the current Gift Aid claim.';
      setSubmitError(message);
    } finally {
      setSubmitBusy(false);
    }
  }, [currentBatch?.id]);

  const removeGiftFromClaim = useCallback(
    async (giftId: string) => {
      const normalizedId = giftId.trim();
      if (!normalizedId) {
        return false;
      }

      setRemoveBusyGiftId(normalizedId);
      setRemoveError(null);
      setRemoveNotice(null);

      try {
        await updateGift(normalizedId, {
          giftAidClaimBatchId: null,
        });
        setRemoveNotice(`Removed gift ${normalizedId} from the current claim.`);
        await load('refresh');
        return true;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to remove gift from the current claim.';
        setRemoveError(message);
        return false;
      } finally {
        setRemoveBusyGiftId(null);
      }
    },
    [load],
  );

  return {
    currentBatch,
    claimGifts,
    needsReviewGifts,
    loading,
    error,
    refreshing,
    submitBusy,
    submitError,
    submitNotice,
    removeBusyGiftId,
    removeError,
    removeNotice,
    refresh,
    submitCurrentClaim,
    removeGiftFromClaim,
  };
}
