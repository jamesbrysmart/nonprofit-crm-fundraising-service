import { fetchJson } from '../api-shared/http';

export interface RecurringAgreementListItem {
  donorId?: string;
  donorName?: string;
  donorEmail?: string;
  id: string;
  contactId?: string;
  contactName?: string;
  contactEmail?: string;
  status?: string;
  cadence?: string;
  intervalCount?: number;
  amountMicros?: number;
  currencyCode?: string;
  nextExpectedAt?: string;
  autoProcessEnabled?: boolean;
  provider?: string;
  providerAgreementId?: string;
  providerPaymentMethodId?: string;
}

export async function fetchRecurringAgreements(
  params: { limit?: number } = {},
): Promise<RecurringAgreementListItem[]> {
  const queryParams: Record<string, unknown> = {};
  if (typeof params.limit === 'number' && Number.isFinite(params.limit)) {
    queryParams.limit = Math.max(1, params.limit);
  }

  const payload = await fetchJson<{
    data?: { recurringAgreements?: unknown[] };
  }>('/api/fundraising/recurring-agreements', { params: queryParams });

  const items = Array.isArray(payload.data?.recurringAgreements)
    ? payload.data?.recurringAgreements
    : [];

  return items
    .map((entry) => normalizeRecurringAgreement(entry))
    .filter((entry): entry is RecurringAgreementListItem => Boolean(entry));
}

function normalizeRecurringAgreement(entry: unknown): RecurringAgreementListItem | null {
  if (!entry || typeof entry !== 'object') {
    return null;
  }

  const record = entry as Record<string, unknown>;
  const id = typeof record.id === 'string' && record.id.trim().length > 0 ? record.id.trim() : null;
  if (!id) {
    return null;
  }

  const amountField = record.amount;
  const amountMicros =
    amountField && typeof amountField === 'object'
      ? typeof (amountField as Record<string, unknown>).amountMicros === 'number' &&
        Number.isFinite((amountField as Record<string, unknown>).amountMicros as number)
        ? ((amountField as Record<string, unknown>).amountMicros as number)
        : undefined
      : undefined;
  const currencyCode =
    amountField && typeof amountField === 'object'
      ? typeof (amountField as Record<string, unknown>).currencyCode === 'string'
        ? ((amountField as Record<string, unknown>).currencyCode as string)
        : undefined
      : undefined;
  const donor =
    record.donor && typeof record.donor === 'object'
      ? (record.donor as Record<string, unknown>)
      : undefined;
  const contact =
    record.contact && typeof record.contact === 'object'
      ? (record.contact as Record<string, unknown>)
      : undefined;
  const donorNameField =
    donor?.name && typeof donor.name === 'object'
      ? (donor.name as Record<string, unknown>)
      : undefined;
  const contactNameField =
    contact?.name && typeof contact.name === 'object'
      ? (contact.name as Record<string, unknown>)
      : undefined;
  const donorFirstName =
    typeof donorNameField?.firstName === 'string' && donorNameField.firstName.trim().length > 0
      ? donorNameField.firstName.trim()
      : typeof donor?.firstName === 'string' && donor.firstName.trim().length > 0
        ? donor.firstName.trim()
        : undefined;
  const donorLastName =
    typeof donorNameField?.lastName === 'string' && donorNameField.lastName.trim().length > 0
      ? donorNameField.lastName.trim()
      : typeof donor?.lastName === 'string' && donor.lastName.trim().length > 0
        ? donor.lastName.trim()
        : undefined;
  const contactFirstName =
    typeof contactNameField?.firstName === 'string' && contactNameField.firstName.trim().length > 0
      ? contactNameField.firstName.trim()
      : typeof contact?.firstName === 'string' && contact.firstName.trim().length > 0
        ? contact.firstName.trim()
        : undefined;
  const contactLastName =
    typeof contactNameField?.lastName === 'string' && contactNameField.lastName.trim().length > 0
      ? contactNameField.lastName.trim()
      : typeof contact?.lastName === 'string' && contact.lastName.trim().length > 0
        ? contact.lastName.trim()
        : undefined;
  const donorName =
    typeof record.donorName === 'string' && record.donorName.trim().length > 0
      ? record.donorName.trim()
      : typeof donorNameField?.fullName === 'string' && donorNameField.fullName.trim().length > 0
        ? donorNameField.fullName.trim()
        : typeof donor?.fullName === 'string' && donor.fullName.trim().length > 0
          ? donor.fullName.trim()
          : typeof donor?.name === 'string' && donor.name.trim().length > 0
            ? donor.name.trim()
            : [donorFirstName, donorLastName].filter(Boolean).join(' ').trim() || undefined;
  const contactName =
    typeof record.contactName === 'string' && record.contactName.trim().length > 0
      ? record.contactName.trim()
      : typeof contactNameField?.fullName === 'string' && contactNameField.fullName.trim().length > 0
        ? contactNameField.fullName.trim()
        : typeof contact?.fullName === 'string' && contact.fullName.trim().length > 0
          ? contact.fullName.trim()
          : typeof contact?.name === 'string' && contact.name.trim().length > 0
            ? contact.name.trim()
            : [contactFirstName, contactLastName].filter(Boolean).join(' ').trim() || undefined;
  const donorEmail =
    typeof record.donorEmail === 'string' && record.donorEmail.trim().length > 0
      ? record.donorEmail.trim()
      : typeof donor?.email === 'string' && donor.email.trim().length > 0
        ? donor.email.trim()
        : donor?.emails &&
            typeof donor.emails === 'object' &&
            typeof (donor.emails as Record<string, unknown>).primaryEmail === 'string' &&
            ((donor.emails as Record<string, unknown>).primaryEmail as string).trim().length > 0
          ? ((donor.emails as Record<string, unknown>).primaryEmail as string).trim()
          : undefined;
  const contactEmail =
    typeof record.contactEmail === 'string' && record.contactEmail.trim().length > 0
      ? record.contactEmail.trim()
      : typeof contact?.email === 'string' && contact.email.trim().length > 0
        ? contact.email.trim()
        : contact?.emails &&
            typeof contact.emails === 'object' &&
            typeof (contact.emails as Record<string, unknown>).primaryEmail === 'string' &&
            ((contact.emails as Record<string, unknown>).primaryEmail as string).trim().length > 0
          ? ((contact.emails as Record<string, unknown>).primaryEmail as string).trim()
          : undefined;
  const donorId =
    typeof record.donorId === 'string' && record.donorId.trim().length > 0
      ? record.donorId.trim()
      : typeof donor?.id === 'string' && donor.id.trim().length > 0
        ? donor.id.trim()
        : undefined;
  const contactId =
    typeof record.contactId === 'string' && record.contactId.trim().length > 0
      ? record.contactId.trim()
      : typeof contact?.id === 'string' && contact.id.trim().length > 0
        ? contact.id.trim()
        : undefined;

  return {
    id,
    donorId,
    donorName,
    donorEmail,
    contactId,
    contactName,
    contactEmail,
    status: typeof record.status === 'string' ? record.status : undefined,
    cadence: typeof record.cadence === 'string' ? record.cadence : undefined,
    intervalCount:
      typeof record.intervalCount === 'number' && Number.isFinite(record.intervalCount)
        ? record.intervalCount
        : undefined,
    amountMicros,
    currencyCode,
    nextExpectedAt: typeof record.nextExpectedAt === 'string' ? record.nextExpectedAt : undefined,
    autoProcessEnabled:
      typeof record.autoProcessEnabled === 'boolean' ? record.autoProcessEnabled : undefined,
    provider: typeof record.provider === 'string' ? record.provider : undefined,
    providerAgreementId:
      typeof record.providerAgreementId === 'string' ? record.providerAgreementId : undefined,
    providerPaymentMethodId:
      typeof record.providerPaymentMethodId === 'string'
        ? record.providerPaymentMethodId
        : undefined,
  };
}
