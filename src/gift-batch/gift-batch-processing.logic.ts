import { GiftStagingListItem } from '../gift-staging/gift-staging.service';

export interface BatchIdentityReadinessSummary {
  resolved: number;
  unresolved: number;
  insufficientIdentity: number;
  partialReviewPending: number;
}

const BATCH_ROW_PROCESSABLE_STATUSES = new Set([
  'ready_for_process',
  'process_failed',
]);

export function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function isRowInBatch(
  row: Pick<GiftStagingListItem, 'giftBatchId'>,
  batchId: string,
): boolean {
  const rowBatchId = normalizeOptionalString(row.giftBatchId);
  return Boolean(rowBatchId && rowBatchId === batchId);
}

export function isRowBatchProcessable(
  row: Pick<GiftStagingListItem, 'processingStatus'>,
): boolean {
  const status = normalizeOptionalString(row.processingStatus);
  if (!status) {
    return false;
  }
  return BATCH_ROW_PROCESSABLE_STATUSES.has(status);
}

export function requiresRowFallbackForParity(
  row: Pick<GiftStagingListItem, 'recurringAgreementId'>,
): boolean {
  const recurringAgreementId = normalizeOptionalString(row.recurringAgreementId);
  // Recurring-linked rows stay on row path until batch path has explicit parity.
  return Boolean(recurringAgreementId);
}

export function computeIdentityReadiness(
  candidates: GiftStagingListItem[],
): BatchIdentityReadinessSummary {
  let resolved = 0;
  let insufficientIdentity = 0;
  let partialReviewPending = 0;

  for (const row of candidates) {
    if (hasResolvedIdentity(row)) {
      resolved += 1;
      continue;
    }

    const identityResolutionStatus = extractIdentityResolutionStatus(
      row.processingDiagnostics,
    );
    if (identityResolutionStatus === 'partial_match_review') {
      partialReviewPending += 1;
      continue;
    }
    if (identityResolutionStatus === 'insufficient_identity') {
      insufficientIdentity += 1;
      continue;
    }
    if (!hasSufficientIdentityInput(row)) {
      insufficientIdentity += 1;
    }
  }

  return {
    resolved,
    unresolved: Math.max(0, candidates.length - resolved),
    insufficientIdentity,
    partialReviewPending,
  };
}

function hasResolvedIdentity(
  row: Pick<GiftStagingListItem, 'donorId' | 'companyId'>,
): boolean {
  return Boolean(
    normalizeOptionalString(row.donorId) ||
      normalizeOptionalString(row.companyId),
  );
}

function hasSufficientIdentityInput(
  row: Pick<GiftStagingListItem, 'donorFirstName' | 'donorLastName'>,
): boolean {
  return Boolean(
    normalizeOptionalString(row.donorFirstName) &&
      normalizeOptionalString(row.donorLastName),
  );
}

function extractIdentityResolutionStatus(
  diagnostics: Record<string, unknown> | undefined,
): string | undefined {
  if (!diagnostics || typeof diagnostics !== 'object') {
    return undefined;
  }
  const identityResolution = (diagnostics as Record<string, unknown>)
    .identityResolution;
  if (!identityResolution || typeof identityResolution !== 'object') {
    return undefined;
  }
  const status = (identityResolution as Record<string, unknown>).status;
  return typeof status === 'string' && status.trim().length > 0
    ? status.trim()
    : undefined;
}
