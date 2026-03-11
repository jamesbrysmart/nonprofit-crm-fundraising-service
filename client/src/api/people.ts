import { fetchJson } from '../api-shared/http';

export interface PersonRecord {
  id: string;
  name?: {
    firstName?: string | null;
    lastName?: string | null;
    fullName?: string | null;
  } | null;
  emails?: {
    primaryEmail?: string | null;
  } | null;
  updatedAt?: string | null;
  createdAt?: string | null;
}

function normalizePersonRecord(entry: unknown): PersonRecord | null {
  if (!entry || typeof entry !== 'object') {
    return null;
  }

  const record = entry as Record<string, unknown>;
  const id =
    typeof record.id === 'string' && record.id.trim().length > 0
      ? record.id.trim()
      : null;

  if (!id) {
    return null;
  }

  const fullName =
    typeof record.fullName === 'string' && record.fullName.trim().length > 0
      ? record.fullName.trim()
      : undefined;
  const firstName =
    typeof record.firstName === 'string' && record.firstName.trim().length > 0
      ? record.firstName.trim()
      : undefined;
  const lastName =
    typeof record.lastName === 'string' && record.lastName.trim().length > 0
      ? record.lastName.trim()
      : undefined;
  const email =
    typeof record.email === 'string' && record.email.trim().length > 0
      ? record.email.trim()
      : undefined;

  return {
    id,
    name: fullName || firstName || lastName
      ? {
          fullName,
          firstName,
          lastName,
        }
      : undefined,
    emails: email
      ? {
          primaryEmail: email,
        }
      : undefined,
    updatedAt:
      typeof record.updatedAt === 'string' ? record.updatedAt : undefined,
    createdAt:
      typeof record.createdAt === 'string' ? record.createdAt : undefined,
  };
}

export async function fetchPersonById(personId: string): Promise<PersonRecord | null> {
  if (!personId || personId.trim().length === 0) {
    return null;
  }
  try {
    const response = await fetchJson<unknown>(
      `/api/fundraising/people/${encodeURIComponent(personId)}`,
    );
    if (response && typeof response === 'object' && 'data' in (response as Record<string, unknown>)) {
      const wrapped = response as { data?: { person?: unknown } };
      return normalizePersonRecord(wrapped.data?.person ?? null);
    }
    return normalizePersonRecord(response);
  } catch (error) {
    // Surface no result on failure; caller can decide how to handle missing details.
    return null;
  }
}
