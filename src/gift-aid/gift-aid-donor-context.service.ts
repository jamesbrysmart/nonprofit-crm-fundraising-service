import { Injectable } from '@nestjs/common';
import type { MailingAddress } from '../common/mailing-address.types';
import { normalizeMailingAddress } from '../common/mailing-address.util';
import { NormalizedGiftCreatePayload } from '../gift/gift.types';
import { TwentyApiService } from '../twenty/twenty-api.service';

export type GiftAidDonorContext = {
  donorId?: string;
  firstName?: string;
  lastName?: string;
  mailingAddress?: MailingAddress;
};

@Injectable()
export class GiftAidDonorContextService {
  private readonly logContext = GiftAidDonorContextService.name;

  constructor(private readonly twentyApiService: TwentyApiService) {}

  async resolveDonorContext(
    payload: NormalizedGiftCreatePayload,
  ): Promise<GiftAidDonorContext> {
    const donorId = this.normalizeString(payload.donorId);
    const payloadContext = this.buildPayloadContext(payload);

    if (!donorId) {
      return payloadContext;
    }

    // Resolve donor identity and address inside the Gift Aid layer so core gift
    // processing stays unaware of Gift Aid-specific sufficiency checks.
    const donorRecord = await this.getDonorById(donorId);

    return {
      donorId,
      firstName: donorRecord?.firstName ?? payloadContext.firstName,
      lastName: donorRecord?.lastName ?? payloadContext.lastName,
      mailingAddress: donorRecord?.mailingAddress ?? payloadContext.mailingAddress,
    };
  }

  private async getDonorById(
    donorId: string,
  ): Promise<GiftAidDonorContext | undefined> {
    const response = await this.twentyApiService.request(
      'GET',
      `/people/${encodeURIComponent(donorId)}`,
      undefined,
      this.logContext,
    );

    return extractGiftAidDonorContext(response);
  }

  private buildPayloadContext(
    payload: NormalizedGiftCreatePayload,
  ): GiftAidDonorContext {
    return {
      donorId: this.normalizeString(payload.donorId),
      firstName: this.normalizeString(payload.donorFirstName),
      lastName: this.normalizeString(payload.donorLastName),
      mailingAddress: this.normalizeAddress(payload.donorAddress),
    };
  }

  private normalizeString(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private normalizeAddress(value: unknown): MailingAddress | undefined {
    return normalizeMailingAddress(value);
  }
}

function extractGiftAidDonorContext(
  response: unknown,
): GiftAidDonorContext | undefined {
  const record = extractObjectCandidate(response);
  if (!record) {
    return undefined;
  }

  const name = isPlainObject(record.name) ? record.name : undefined;
  const mailingAddress = isPlainObject(record.mailingAddress)
    ? normalizeAddress(record.mailingAddress)
    : undefined;

  return {
    donorId: typeof record.id === 'string' ? record.id : undefined,
    firstName:
      typeof name?.firstName === 'string' ? name.firstName.trim() : undefined,
    lastName:
      typeof name?.lastName === 'string' ? name.lastName.trim() : undefined,
    mailingAddress,
  };
}

function extractObjectCandidate(
  response: unknown,
): Record<string, unknown> | undefined {
  const responseRecord = isPlainObject(response) ? response : undefined;
  const data = isPlainObject(responseRecord?.data) ? responseRecord.data : undefined;

  if (data && isPlainObject(data.person)) {
    return data.person;
  }

  if (data && typeof data.id === 'string') {
    return data;
  }

  if (responseRecord && typeof responseRecord.id === 'string') {
    return responseRecord;
  }

  return undefined;
}

function normalizeAddress(value: Record<string, unknown>): MailingAddress | undefined {
  return normalizeMailingAddress(value);
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
