import type { MailingAddress } from './mailing-address.types';

const ADDRESS_KEYS: Array<keyof MailingAddress> = [
  'line1',
  'line2',
  'city',
  'region',
  'postalCode',
  'country',
  'type',
];

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeOptionalString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export const normalizeMailingAddress = (
  value: unknown,
): MailingAddress | undefined => {
  if (!isPlainObject(value)) {
    return undefined;
  }

  const normalized: MailingAddress = {};
  for (const key of ADDRESS_KEYS) {
    const normalizedValue = normalizeOptionalString(value[key]);
    if (normalizedValue) {
      normalized[key] = normalizedValue;
    }
  }

  return Object.keys(normalized).length > 0 ? normalized : undefined;
};

export const hasMinimumGiftAidAddress = (
  address: MailingAddress | undefined,
): boolean =>
  normalizeOptionalString(address?.line1) !== undefined &&
  normalizeOptionalString(address?.postalCode) !== undefined;
