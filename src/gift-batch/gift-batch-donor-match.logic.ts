import {
  GiftStagingListItem,
  GiftStagingUpdateInput,
} from '../gift-staging/gift-staging.service';
import {
  DuplicateLookupResult,
  PersonIdentityInput,
} from '../identity-resolution/person-identity.service';

interface DonorMatchOutcomeTemplateLike {
  status: string;
  reason?: string;
  matchedDonorId?: string;
  candidateDonorIds?: string[];
}

interface IdentityResolutionDiagnosticsLike {
  status: string;
  runId: string;
  reason?: string;
  matchedDonorId?: string;
  candidateDonorIds?: string[];
  processedAt: string;
}

export function resolveOutcomeFromCandidates(
  contact: PersonIdentityInput,
  candidates: DuplicateLookupResult['candidates'],
): DonorMatchOutcomeTemplateLike {
  const candidateIds = candidates?.candidateIds ?? [];
  if (candidateIds.length === 0) {
    return {
      status: 'no_match',
      reason: 'no_duplicate_candidates',
    };
  }

  if (contact.email && candidates?.emailMatchedId) {
    return {
      status: 'auto_linked',
      matchedDonorId: candidates.emailMatchedId,
      candidateDonorIds: candidateIds,
      reason: 'email_exact_duplicate',
    };
  }

  return {
    status: 'partial_match_review',
    candidateDonorIds: candidateIds,
    reason: 'non_exact_duplicate_candidates',
  };
}

export function serializeUpdatesForGrouping(
  updates: GiftStagingUpdateInput,
): string {
  const sanitize = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map((entry) => sanitize(entry));
    }
    if (value && typeof value === 'object') {
      const sorted = Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, sanitize(entry)]);
      return Object.fromEntries(sorted);
    }
    return value;
  };
  return JSON.stringify(sanitize(updates));
}

export function buildDiagnosticsPayloadForDonorMatch(
  existing: Record<string, unknown> | undefined,
  runId: string,
  outcome: DonorMatchOutcomeTemplateLike,
  processedAt = new Date().toISOString(),
): Record<string, unknown> {
  const diagnostics: Record<string, unknown> =
    existing && isPlainObjectForDonorMatch(existing) ? { ...existing } : {};

  const existingIdentityResolution = extractExistingIdentityResolutionFromDiagnostics(
    diagnostics,
  );
  if (
    existingIdentityResolution &&
    isSameIdentityResolutionOutcome(
      existingIdentityResolution,
      outcome,
    )
  ) {
    diagnostics.identityResolution = existingIdentityResolution;
    return diagnostics;
  }

  const identityResolution: IdentityResolutionDiagnosticsLike = {
    runId,
    status: outcome.status,
    reason: outcome.reason,
    matchedDonorId: outcome.matchedDonorId,
    candidateDonorIds: outcome.candidateDonorIds,
    processedAt,
  };

  diagnostics.identityResolution = pruneUndefined(identityResolution);
  return diagnostics;
}

export function extractExistingIdentityResolutionFromDiagnostics(
  diagnostics: Record<string, unknown>,
): IdentityResolutionDiagnosticsLike | undefined {
  const raw = diagnostics.identityResolution;
  if (!isPlainObjectForDonorMatch(raw)) {
    return undefined;
  }

  const status = normalizeOptionalStringForDonorMatch(
    raw.status as string | undefined,
  );
  if (!status) {
    return undefined;
  }

  const normalized = pruneUndefined({
    status,
    runId:
      normalizeOptionalStringForDonorMatch(raw.runId as string | undefined) ??
      '',
    reason: normalizeOptionalStringForDonorMatch(
      raw.reason as string | undefined,
    ),
    matchedDonorId: normalizeOptionalStringForDonorMatch(
      raw.matchedDonorId as string | undefined,
    ),
    candidateDonorIds: normalizeCandidateIdsForDonorMatch(
      raw.candidateDonorIds as unknown,
    ),
    processedAt:
      normalizeOptionalStringForDonorMatch(
        raw.processedAt as string | undefined,
      ) ?? '',
  }) as IdentityResolutionDiagnosticsLike;

  return normalized;
}

export function isSameIdentityResolutionOutcome(
  existing: IdentityResolutionDiagnosticsLike,
  outcome: DonorMatchOutcomeTemplateLike,
): boolean {
  return (
    existing.status === outcome.status &&
    normalizeOptionalStringForDonorMatch(existing.reason) ===
      normalizeOptionalStringForDonorMatch(outcome.reason) &&
    normalizeOptionalStringForDonorMatch(existing.matchedDonorId) ===
      normalizeOptionalStringForDonorMatch(outcome.matchedDonorId) &&
    serializeComparableValueForDonorMatch(existing.candidateDonorIds) ===
      serializeComparableValueForDonorMatch(
        normalizeCandidateIdsForDonorMatch(outcome.candidateDonorIds),
      )
  );
}

export function normalizeCandidateIdsForDonorMatch(
  value: unknown,
): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const normalized = value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter((entry) => entry.length > 0);

  if (normalized.length === 0) {
    return [];
  }

  return Array.from(new Set(normalized)).sort();
}

export function serializeComparableValueForDonorMatch(value: unknown): string {
  const sanitize = (entry: unknown): unknown => {
    if (Array.isArray(entry)) {
      return entry.map((item) => sanitize(item));
    }
    if (entry && typeof entry === 'object') {
      const sorted = Object.entries(entry as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, sanitize(item)]);
      return Object.fromEntries(sorted);
    }
    if (entry === undefined) {
      return null;
    }
    if (typeof entry === 'string') {
      return entry.trim();
    }
    return entry;
  };

  return JSON.stringify(sanitize(value));
}

export function isRowInBatchForDonorMatch(
  row: Pick<GiftStagingListItem, 'giftBatchId'>,
  batchId: string,
): boolean {
  const rowBatchId = normalizeOptionalStringForDonorMatch(row.giftBatchId);
  return Boolean(rowBatchId && rowBatchId === batchId);
}

export function resolveDedupeStatusForDonorMatch(
  outcomeStatus: string,
  currentStatus?: string,
): string | undefined {
  if (
    outcomeStatus === 'auto_linked' ||
    outcomeStatus === 'already_resolved' ||
    outcomeStatus === 'created_donor'
  ) {
    return 'matched_existing';
  }
  if (outcomeStatus === 'partial_match_review') {
    return 'needs_review';
  }
  if (outcomeStatus === 'error') {
    return 'needs_review';
  }

  return normalizeOptionalStringForDonorMatch(currentStatus) ?? 'pending';
}

export function extractContactForDonorMatch(
  row: Pick<CreateDonorRowLike, 'donorFirstName' | 'donorLastName' | 'donorEmail'>,
): PersonIdentityInput {
  return {
    firstName: normalizeOptionalStringForDonorMatch(row.donorFirstName),
    lastName: normalizeOptionalStringForDonorMatch(row.donorLastName),
    email: normalizeOptionalStringForDonorMatch(row.donorEmail),
  };
}

interface CreateDonorRowLike {
  donorFirstName?: string;
  donorLastName?: string;
  donorEmail?: string;
}

export function buildIdentityKeyForDonorMatch(
  contact: PersonIdentityInput,
): string {
  return [
    normalizeOptionalStringForDonorMatch(contact.firstName)?.toLowerCase() ??
      '',
    normalizeOptionalStringForDonorMatch(contact.lastName)?.toLowerCase() ??
      '',
    normalizeOptionalStringForDonorMatch(contact.email)?.toLowerCase() ?? '',
  ].join('|');
}

export function normalizeOptionalStringForDonorMatch(
  value: unknown,
): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function hasNonEmptyStringForDonorMatch(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isPlainObjectForDonorMatch(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pruneUndefined<T extends object>(input: T): T {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      output[key] = value;
    }
  }
  return output as T;
}
