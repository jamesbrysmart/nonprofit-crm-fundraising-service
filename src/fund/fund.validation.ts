import { BadRequestException } from '@nestjs/common';

export interface FundWritePayload extends Record<string, unknown> {
  name?: string;
  code?: string | null;
  description?: string | null;
  isActive?: boolean | null;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeOptionalString = (
  target: Record<string, unknown>,
  key: string,
  value: unknown,
  options: { allowNull?: boolean } = {},
): void => {
  if (value === undefined) {
    return;
  }

  if (value === null) {
    if (options.allowNull) {
      target[key] = null;
      return;
    }
    throw new BadRequestException(`${key} cannot be null`);
  }

  if (typeof value !== 'string') {
    throw new BadRequestException(`${key} must be a string`);
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    if (options.allowNull) {
      target[key] = null;
    }
    return;
  }

  target[key] = trimmed;
};

const normalizeOptionalBoolean = (
  target: Record<string, unknown>,
  key: string,
  value: unknown,
  options: { allowNull?: boolean } = {},
): void => {
  if (value === undefined) {
    return;
  }
  if (value === null) {
    if (options.allowNull) {
      target[key] = null;
      return;
    }
    throw new BadRequestException(`${key} cannot be null`);
  }
  if (typeof value !== 'boolean') {
    throw new BadRequestException(`${key} must be a boolean`);
  }
  target[key] = value;
};

const normalizeFundPayload = (
  payload: unknown,
  options: { requireName: boolean },
): FundWritePayload => {
  if (!isPlainObject(payload)) {
    throw new BadRequestException('Fund payload must be an object');
  }

  const result: FundWritePayload = {};

  if (
    options.requireName ||
    Object.prototype.hasOwnProperty.call(payload, 'name')
  ) {
    const value = payload.name;
    if (typeof value !== 'string') {
      throw new BadRequestException('name must be a string');
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      throw new BadRequestException('name is required');
    }
    result.name = trimmed;
  }

  normalizeOptionalString(result, 'code', payload.code, { allowNull: true });
  normalizeOptionalString(result, 'description', payload.description, {
    allowNull: true,
  });
  normalizeOptionalBoolean(result, 'isActive', payload.isActive, {
    allowNull: true,
  });

  if (Object.keys(result).length === 0) {
    throw new BadRequestException('At least one fund field must be provided');
  }

  return result;
};

export const validateCreateFundPayload = (payload: unknown): FundWritePayload =>
  normalizeFundPayload(payload, { requireName: true });

export const validateUpdateFundPayload = (payload: unknown): FundWritePayload =>
  normalizeFundPayload(payload, { requireName: false });

export const ensureCreateFundResponse = (body: unknown): void => {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    throw new BadRequestException('unexpected Twenty response (missing data)');
  }

  const createFund = body.data.createFund;
  if (!isPlainObject(createFund) || typeof createFund.id !== 'string') {
    throw new BadRequestException(
      'unexpected Twenty response (missing createFund)',
    );
  }
};

export const ensureFundListResponse = (body: unknown): void => {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    throw new BadRequestException('unexpected Twenty response (missing data)');
  }

  const funds = body.data.funds;
  if (!Array.isArray(funds)) {
    throw new BadRequestException('unexpected Twenty response (missing funds)');
  }
};

export const ensureGetFundResponse = (body: unknown): void => {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    throw new BadRequestException('unexpected Twenty response (missing data)');
  }

  const fund = body.data.fund;
  if (!isPlainObject(fund) || typeof fund.id !== 'string') {
    throw new BadRequestException('unexpected Twenty response (missing fund)');
  }
};

export const ensureUpdateFundResponse = (body: unknown): void => {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    throw new BadRequestException('unexpected Twenty response (missing data)');
  }

  const updateFund = body.data.updateFund;
  if (!isPlainObject(updateFund) || typeof updateFund.id !== 'string') {
    throw new BadRequestException(
      'unexpected Twenty response (missing updateFund)',
    );
  }
};
