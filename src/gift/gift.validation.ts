import { BadRequestException } from '@nestjs/common';
import type { MailingAddress } from '../common/mailing-address.types';
import { normalizeMailingAddress } from '../common/mailing-address.util';

const ALLOWED_STRING_FIELDS = new Set([
  'contactId',
  'companyId',
  'appealId',
  'appealSegmentId',
  'trackingCodeId',
  'fundId',
  'opportunityId',
  'giftDate',
  'name',
  'description',
  'notes',
  'externalId',
  'paymentMethod',
  'giftBatchId',
  'intakeSource',
  'sourceFingerprint',
  'recurringAgreementId',
  'provider',
  'providerAgreementId',
  'providerPaymentId',
  'expectedAt',
  'recurringStatus',
  'giftIntent',
  'inKindDescription',
  'giftPayoutId',
  'giftAidDeclarationDate',
  'giftAidCoverageScope',
  'giftAidDeclarationSource',
  'giftAidTextVersion',
  'giftAidStatus',
  'giftAidReasonCode',
  'giftAidDecisionSource',
  'giftAidDeclarationId',
  'giftAidLastEvaluatedAt',
  'giftAidClaimBatchId',
]);

const ALLOWED_NUMBER_FIELDS = new Set(['estimatedValue']);

const ALLOWED_BOOLEAN_FIELDS = new Set([
  'giftAidRequested',
  'giftAidDeclarationCaptured',
  'autoProcess',
  'isInKind',
]);

type Writable<T> = { -readonly [K in keyof T]: T[K] };

export type GiftAmount = {
  amountMicros: number;
  currencyCode: string;
};

export type GiftCreatePayload = Writable<
  {
    amount: GiftAmount;
    feeAmount?: GiftAmount;
  } & Record<string, unknown>
> & {
  giftAidRequested?: boolean;
  giftAidDeclarationCaptured?: boolean;
  giftAidDeclarationDate?: string;
  giftAidCoverageScope?: string;
  giftAidDeclarationSource?: string;
  giftAidTextVersion?: string;
  giftAidStatus?: 'claimable' | 'not_claimable' | 'needs_review';
  giftAidReasonCode?: string;
  giftAidDecisionSource?: 'system' | 'manual_override';
  giftAidDeclarationId?: string;
  giftAidLastEvaluatedAt?: string;
  giftAidClaimBatchId?: string;
  giftBatchId?: string;
  paymentMethod?: string;
  intakeSource?: string;
  sourceFingerprint?: string;
  autoProcess?: boolean;
  giftPayoutId?: string;
  donorAddress?: MailingAddress;
};

export type GiftUpdatePayload = Partial<GiftCreatePayload> & {
  giftAidClaimBatchId?: string | null;
};
export type GiftStagingIntakePayload = GiftCreatePayload & {
  donorId?: string;
  donorFirstName?: string;
  donorLastName?: string;
  donorEmail?: string;
  donorAddress?: MailingAddress;
  organizationName?: string;
};

const ALLOWED_NULLABLE_UPDATE_FIELDS = new Set(['giftAidClaimBatchId']);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parseAmount = (
  input: unknown,
  context: 'create' | 'update',
): GiftAmount => {
  if (!isPlainObject(input)) {
    throw new BadRequestException('amount must be an object');
  }

  const { currencyCode, amountMicros } = input;

  if (typeof currencyCode !== 'string' || currencyCode.trim() === '') {
    throw new BadRequestException(
      'amount.currencyCode must be a non-empty string',
    );
  }

  if (amountMicros === undefined || amountMicros === null) {
    if (context === 'create') {
      throw new BadRequestException('amount.amountMicros is required');
    }
    throw new BadRequestException('amount.amountMicros cannot be null');
  }

  if (typeof amountMicros !== 'number') {
    throw new BadRequestException('amount.amountMicros must be numeric');
  }

  if (!Number.isFinite(amountMicros)) {
    throw new BadRequestException('amount.amountMicros must be numeric');
  }

  return {
    amountMicros,
    currencyCode: currencyCode.trim(),
  };
};

const normalizeStringField = (
  payload: Record<string, unknown>,
  key: string,
  value: unknown,
) => {
  if (typeof value !== 'string') {
    throw new BadRequestException(`${key} must be a string`);
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return;
  }

  payload[key] = trimmed;
};

const normalizeNumberField = (
  payload: Record<string, unknown>,
  key: string,
  value: unknown,
) => {
  if (typeof value !== 'number') {
    throw new BadRequestException(`${key} must be a number`);
  }

  payload[key] = value;
};

const normalizeBooleanField = (
  payload: Record<string, unknown>,
  key: string,
  value: unknown,
) => {
  if (typeof value !== 'boolean') {
    throw new BadRequestException(`${key} must be a boolean`);
  }

  payload[key] = value;
};

const normalizeAddressField = (
  value: unknown,
  fieldName: string,
): MailingAddress | undefined => {
  if (!isPlainObject(value)) {
    throw new BadRequestException(`${fieldName} must be an object`);
  }

  for (const [key, raw] of Object.entries(value)) {
    if (raw !== undefined && typeof raw !== 'string') {
      throw new BadRequestException(`${fieldName}.${key} must be a string`);
    }
  }

  return normalizeMailingAddress(value);
};

const collectAllowedFields = (
  source: Record<string, unknown>,
  context: 'create' | 'update' | 'staging',
): Record<string, unknown> => {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(source)) {
    if (key === 'amount') {
      continue;
    }

    if (key === 'contact' && isPlainObject(value)) {
      const contact = normalizeContact(value, context);
      if (contact) {
        result.contact = contact;
      }
      continue;
    }

    if (key === 'donorAddress') {
      if (value !== undefined) {
        const normalizedAddress = normalizeAddressField(value, key);
        if (normalizedAddress) {
          result.donorAddress = normalizedAddress;
        }
      }
      continue;
    }

    if (ALLOWED_STRING_FIELDS.has(key)) {
      if (
        context === 'update' &&
        value === null &&
        ALLOWED_NULLABLE_UPDATE_FIELDS.has(key)
      ) {
        result[key] = null;
        continue;
      }

      if (value !== undefined) {
        normalizeStringField(result, key, value);
      }
      continue;
    }

    if (key === 'feeAmount') {
      if (value === undefined || value === null) {
        continue;
      }
      const parseContext = context === 'update' ? 'update' : 'create';
      result.feeAmount = parseAmount(value, parseContext);
      continue;
    }

    if (ALLOWED_NUMBER_FIELDS.has(key)) {
      normalizeNumberField(result, key, value);
      continue;
    }

    if (ALLOWED_BOOLEAN_FIELDS.has(key)) {
      normalizeBooleanField(result, key, value);
      continue;
    }

    if (key === 'providerContext') {
      if (
        value === undefined ||
        value === null ||
        typeof value === 'string' ||
        isPlainObject(value)
      ) {
        result.providerContext = value;
      } else {
        throw new BadRequestException(
          'providerContext must be an object or JSON string',
        );
      }
      continue;
    }

    if (key === 'recurringMetadata') {
      if (value === undefined || value === null) {
        continue;
      }
      if (!isPlainObject(value)) {
        throw new BadRequestException('recurringMetadata must be an object');
      }
      result.recurringMetadata = value;
      continue;
    }

    if (context === 'update') {
      result[key] = value;
    }
  }

  return result;
};

const normalizeContact = (
  payload: Record<string, unknown>,
  context: 'create' | 'update' | 'staging',
): Record<string, unknown> | undefined => {
  const { firstName, lastName, email, mailingAddress } = payload;
  const normalized: Record<string, unknown> = {};

  const normalizedFirstName =
    typeof firstName === 'string' && firstName.trim().length > 0
      ? firstName.trim()
      : undefined;
  const normalizedLastName =
    typeof lastName === 'string' && lastName.trim().length > 0
      ? lastName.trim()
      : undefined;
  const normalizedEmail =
    typeof email === 'string' && email.trim().length > 0
      ? email.trim()
      : undefined;

  if (normalizedFirstName) {
    normalized.firstName = normalizedFirstName;
  }
  if (normalizedLastName) {
    normalized.lastName = normalizedLastName;
  }
  if (email !== undefined) {
    if (typeof email !== 'string') {
      throw new BadRequestException(
        'contact.email, if provided, must be a non-empty string',
      );
    }
    if (normalizedEmail) {
      normalized.email = normalizedEmail;
    } else if (context !== 'staging') {
      throw new BadRequestException(
        'contact.email, if provided, must be a non-empty string',
      );
    }
  }

  if (context === 'create' && (!normalizedFirstName || !normalizedLastName)) {
    throw new BadRequestException(
      'contact.firstName and contact.lastName are required when creating a gift contact',
    );
  }

  if (mailingAddress !== undefined) {
    const normalizedAddress = normalizeAddressField(
      mailingAddress,
      'contact.mailingAddress',
    );
    if (normalizedAddress) {
      normalized.mailingAddress = normalizedAddress;
    } else if (context !== 'staging') {
      throw new BadRequestException(
        'contact.mailingAddress must include at least one field when provided',
      );
    }
  }

  return Object.keys(normalized).length > 0 ? normalized : undefined;
};

export const validateCreateGiftPayload = (body: unknown): GiftCreatePayload => {
  if (!isPlainObject(body)) {
    throw new BadRequestException('payload must be an object');
  }

  if (body.amount === undefined) {
    throw new BadRequestException('amount is required');
  }

  const sanitized: Record<string, unknown> = collectAllowedFields(
    body,
    'create',
  );

  const parsedAmount = parseAmount(body.amount, 'create');
  sanitized.amount = parsedAmount;

  const giftIntent =
    typeof sanitized.giftIntent === 'string' ? sanitized.giftIntent : undefined;
  const companyId =
    typeof sanitized.companyId === 'string' ? sanitized.companyId : undefined;
  const hasContactId =
    typeof sanitized.contactId === 'string' &&
    sanitized.contactId.trim().length > 0;
  const hasInlineContact = sanitized.contact !== undefined;
  const isOrgIntent =
    giftIntent !== undefined && COMPANY_ORG_INTENTS.has(giftIntent);

  if (isOrgIntent) {
    if (!companyId) {
      throw new BadRequestException(
        'companyId is required when giftIntent is grant or corporateInKind',
      );
    }
    if (hasContactId) {
      delete sanitized.contactId;
    }
    if (hasInlineContact) {
      delete sanitized.contact;
    }
  } else if (!hasContactId && !hasInlineContact) {
    throw new BadRequestException(
      'contact or contactId is required unless giftIntent is grant or corporateInKind with companyId',
    );
  }

  return sanitized as GiftCreatePayload;
};

export const validateCreateGiftStagingIntakePayload = (
  body: unknown,
): GiftStagingIntakePayload => {
  if (!isPlainObject(body)) {
    throw new BadRequestException('payload must be an object');
  }

  if (body.amount === undefined) {
    throw new BadRequestException('amount is required');
  }

  const sanitized: Record<string, unknown> = collectAllowedFields(
    body,
    'staging',
  );

  const parsedAmount = parseAmount(body.amount, 'create');
  sanitized.amount = parsedAmount;

  if (body.donorId !== undefined) {
    normalizeStringField(sanitized, 'donorId', body.donorId);
  }
  if (body.donorFirstName !== undefined) {
    normalizeStringField(sanitized, 'donorFirstName', body.donorFirstName);
  }
  if (body.donorLastName !== undefined) {
    normalizeStringField(sanitized, 'donorLastName', body.donorLastName);
  }
  if (body.donorEmail !== undefined) {
    normalizeStringField(sanitized, 'donorEmail', body.donorEmail);
  }
  if (body.donorAddress !== undefined) {
    const normalizedAddress = normalizeAddressField(
      body.donorAddress,
      'donorAddress',
    );
    if (normalizedAddress) {
      sanitized.donorAddress = normalizedAddress;
    }
  }
  if (body.organizationName !== undefined) {
    normalizeStringField(sanitized, 'organizationName', body.organizationName);
  }

  return sanitized as GiftStagingIntakePayload;
};

export const validateUpdateGiftPayload = (body: unknown): GiftUpdatePayload => {
  if (!isPlainObject(body)) {
    throw new BadRequestException('payload must be an object');
  }

  if (Object.keys(body).length === 0) {
    throw new BadRequestException(
      'update payload must include at least one field',
    );
  }

  const sanitized: Record<string, unknown> = collectAllowedFields(
    body,
    'update',
  );

  if (body.amount !== undefined) {
    const parsedAmount = parseAmount(body.amount, 'update');
    sanitized.amount = parsedAmount;
  }

  if (body.feeAmount !== undefined) {
    const parsedFeeAmount = parseAmount(body.feeAmount, 'update');
    sanitized.feeAmount = parsedFeeAmount;
  }

  if (Object.keys(sanitized).length === 0) {
    throw new BadRequestException('no supported fields supplied for update');
  }

  return sanitized as GiftUpdatePayload;
};

export const ensureCreateGiftResponse = (body: unknown): void => {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    throw new BadRequestException('unexpected Twenty response (missing data)');
  }

  const createGift = body.data?.createGift;
  if (!isPlainObject(createGift) || typeof createGift.id !== 'string') {
    throw new BadRequestException(
      'unexpected Twenty response (missing createGift)',
    );
  }
};

export const ensureUpdateGiftResponse = (body: unknown): void => {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    throw new BadRequestException('unexpected Twenty response (missing data)');
  }

  const updateGift = body.data?.updateGift;
  if (!isPlainObject(updateGift) || typeof updateGift.id !== 'string') {
    throw new BadRequestException(
      'unexpected Twenty response (missing updateGift)',
    );
  }
};

export const ensureDeleteGiftResponse = (body: unknown): void => {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    throw new BadRequestException('unexpected Twenty response (missing data)');
  }

  const deleteGift = body.data?.deleteGift;
  if (!isPlainObject(deleteGift) || typeof deleteGift.id !== 'string') {
    throw new BadRequestException(
      'unexpected Twenty response (missing deleteGift)',
    );
  }
};

export const ensureGiftListResponse = (body: unknown): void => {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    throw new BadRequestException('unexpected Twenty response (missing data)');
  }

  const gifts = body.data.gifts;
  if (!Array.isArray(gifts)) {
    throw new BadRequestException(
      'unexpected Twenty response (missing gifts array)',
    );
  }
};

export const ensureGiftGetResponse = (body: unknown): void => {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    throw new BadRequestException('unexpected Twenty response (missing data)');
  }

  const gift = body.data.gift;
  if (!isPlainObject(gift) || typeof gift.id !== 'string') {
    throw new BadRequestException('unexpected Twenty response (missing gift)');
  }
};
const COMPANY_ORG_INTENTS = new Set(['grant', 'corporateInKind']);
