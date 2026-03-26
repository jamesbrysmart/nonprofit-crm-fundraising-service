import { Injectable, Logger } from '@nestjs/common';
import { stringifyQueryValue } from '../common/query-string.utils';
import { NormalizedGiftCreatePayload } from '../gift/gift.types';
import { TwentyApiService } from '../twenty/twenty-api.service';
import { GiftAidDonorContextService } from './gift-aid-donor-context.service';
import type { MailingAddress } from '../common/mailing-address.types';
import { hasMinimumGiftAidAddress } from '../common/mailing-address.util';

type GiftAidDeclarationStatus =
  | 'active'
  | 'insufficient'
  | 'revoked'
  | 'superseded';

export type GiftAidDeclarationRecord = {
  id: string;
  status?: string;
  statusReason?: string;
  declarationDate?: string;
  coverageScope?: string;
  source?: string;
  textVersion?: string;
  revokedAt?: string;
  notes?: string;
  personId?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type CreateGiftAidDeclarationInput = {
  personId: string;
  declarationDate?: string;
  coverageScope?: string;
  source?: string;
  textVersion?: string;
  status: GiftAidDeclarationStatus;
  statusReason?: string;
};

@Injectable()
export class GiftAidDeclarationService {
  private readonly logContext = GiftAidDeclarationService.name;
  private readonly logger = new Logger(GiftAidDeclarationService.name);

  constructor(
    private readonly twentyApiService: TwentyApiService,
    private readonly giftAidDonorContextService: GiftAidDonorContextService,
  ) {}

  async ensureDeclarationForPayload(
    payload: NormalizedGiftCreatePayload,
  ): Promise<NormalizedGiftCreatePayload> {
    const clone: NormalizedGiftCreatePayload = { ...payload };
    if (
      clone.giftAidRequested !== true ||
      clone.giftAidDeclarationCaptured !== true ||
      this.normalizeString(clone.giftAidDeclarationId) !== undefined
    ) {
      return clone;
    }

    const donorId = this.normalizeString(clone.donorId);
    if (!donorId) {
      return clone;
    }

    const donorContext =
      await this.giftAidDonorContextService.resolveDonorContext(clone);
    // Create the declaration as captured fact even when donor data is still
    // incomplete. Gift-level claimability can remain in review while the
    // declaration record exists for later completion.
    const status = this.hasSufficientIdentityAndAddress(donorContext)
      ? 'active'
      : 'insufficient';
    const statusReason =
      status === 'insufficient' ? 'donor_data_incomplete' : undefined;

    const createdDeclaration = await this.createDeclaration({
      personId: donorId,
      declarationDate: this.normalizeString(clone.giftAidDeclarationDate),
      coverageScope: this.normalizeString(clone.giftAidCoverageScope),
      source: this.normalizeString(clone.giftAidDeclarationSource),
      textVersion: this.normalizeString(clone.giftAidTextVersion),
      status,
      statusReason,
    });

    if (createdDeclaration?.id) {
      clone.giftAidDeclarationId = createdDeclaration.id;
    }

    return clone;
  }

  async createDeclaration(
    input: CreateGiftAidDeclarationInput,
  ): Promise<GiftAidDeclarationRecord | undefined> {
    const response = await this.twentyApiService.request(
      'POST',
      '/giftAidDeclarations',
      this.pruneUndefined({
        personId: input.personId,
        declarationDate: input.declarationDate,
        coverageScope: input.coverageScope,
        source: input.source,
        textVersion: input.textVersion,
        status: input.status,
        statusReason: input.statusReason,
      }),
      this.logContext,
    );

    return extractGiftAidDeclarationRecord(response);
  }

  async resolveApplicableDeclaration(
    payload: NormalizedGiftCreatePayload,
  ): Promise<GiftAidDeclarationRecord | undefined> {
    const explicitDeclarationId = this.normalizeString(payload.giftAidDeclarationId);
    if (explicitDeclarationId) {
      // Respect an explicit declaration link first so Gift Aid policy can stay
      // centralized without forcing gift/staging callers to understand
      // declaration lookup rules themselves.
      const explicitDeclaration =
        await this.getDeclarationById(explicitDeclarationId);
      if (
        !this.belongsToResolvedDonor(
          explicitDeclaration,
          this.normalizeString(payload.donorId),
        )
      ) {
        return undefined;
      }
      return this.isApplicableToGift(explicitDeclaration, payload)
        ? explicitDeclaration
        : undefined;
    }

    const donorId = this.normalizeString(payload.donorId);
    if (!donorId) {
      return undefined;
    }

    // This is intentionally still per-record for the first slice so the Gift
    // Aid boundary stays clean while we prove the model. If Gift Aid expands
    // into bulk recalculation or claim assembly, this path should gain a
    // batched variant rather than pushing lookup logic into core flows.
    const declarations = await this.listDeclarationsForPerson(donorId);
    const applicableDeclarations = declarations.filter((declaration) =>
      this.isApplicableToGift(declaration, payload),
    );

    if (applicableDeclarations.length === 0) {
      return undefined;
    }

    if (applicableDeclarations.length > 1) {
      this.logger.warn(
        `Found multiple applicable Gift Aid declarations for person=${donorId}; using the most recent match`,
      );
    }

    return applicableDeclarations
      .sort((left, right) => this.compareByRecency(left, right))
      .at(0);
  }

  async getDeclarationById(
    id: string,
  ): Promise<GiftAidDeclarationRecord | undefined> {
    const response = await this.twentyApiService.request(
      'GET',
      `/giftAidDeclarations/${encodeURIComponent(id)}`,
      undefined,
      this.logContext,
    );

    return extractGiftAidDeclarationRecord(response);
  }

  async listDeclarationsForPerson(
    personId: string,
  ): Promise<GiftAidDeclarationRecord[]> {
    const path = this.buildPath('/giftAidDeclarations', {
      limit: 100,
      filter: `person.id[eq]:\"${personId}\"`,
    });
    const response = await this.twentyApiService.request(
      'GET',
      path,
      undefined,
      this.logContext,
    );

    return extractGiftAidDeclarationRecords(response);
  }

  private isApplicableToGift(
    declaration: GiftAidDeclarationRecord | undefined,
    payload: NormalizedGiftCreatePayload,
  ): declaration is GiftAidDeclarationRecord {
    if (!declaration?.id) {
      return false;
    }

    const status = this.normalizeStatus(declaration.status);
    if (status && status !== 'active') {
      return false;
    }

    if (this.normalizeString(declaration.revokedAt)) {
      return false;
    }

    const declarationDate = this.parseDate(declaration.declarationDate);
    if (!declarationDate) {
      return true;
    }

    const giftDate = this.parseDate(payload.giftDate);
    if (!giftDate) {
      return true;
    }

    if (giftDate >= declarationDate) {
      return true;
    }

    return this.supportsHistoricalCoverage(declaration.coverageScope);
  }

  private supportsHistoricalCoverage(scope: string | undefined): boolean {
    const normalized = this.normalizeString(scope)?.toLowerCase();
    // Keep the first-pass scope interpretation intentionally narrow and
    // string-based until the controlled value set is locked. This lets the
    // declaration model evolve without hard-coding a premature enum contract.
    return (
      normalized === 'past_and_future' ||
      normalized === 'historical_and_future' ||
      normalized === 'retrospective_and_future' ||
      normalized === 'all' ||
      normalized === 'both'
    );
  }

  private compareByRecency(
    left: GiftAidDeclarationRecord,
    right: GiftAidDeclarationRecord,
  ): number {
    const leftDate = this.parseDate(left.declarationDate ?? left.updatedAt ?? left.createdAt);
    const rightDate = this.parseDate(
      right.declarationDate ?? right.updatedAt ?? right.createdAt,
    );
    return (rightDate?.getTime() ?? 0) - (leftDate?.getTime() ?? 0);
  }

  private buildPath(basePath: string, query: Record<string, unknown>): string {
    if (!query || Object.keys(query).length === 0) {
      return basePath;
    }

    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) {
        continue;
      }
      if (Array.isArray(value)) {
        for (const entry of value) {
          if (entry !== undefined && entry !== null) {
            params.append(key, stringifyQueryValue(entry));
          }
        }
        continue;
      }

      params.append(key, stringifyQueryValue(value));
    }

    const serialized = params.toString();
    return serialized ? `${basePath}?${serialized}` : basePath;
  }

  private normalizeStatus(
    value: unknown,
  ): GiftAidDeclarationStatus | undefined {
    return value === 'active' ||
      value === 'insufficient' ||
      value === 'revoked' ||
      value === 'superseded'
      ? value
      : undefined;
  }

  private normalizeString(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private parseDate(value: unknown): Date | undefined {
    const normalized = this.normalizeString(value);
    if (!normalized) {
      return undefined;
    }

    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }

  private hasSufficientIdentityAndAddress(
    donorContext: {
      firstName?: string;
      lastName?: string;
      mailingAddress?: MailingAddress;
    },
  ): boolean {
    return (
      this.normalizeString(donorContext.firstName) !== undefined &&
      this.normalizeString(donorContext.lastName) !== undefined &&
      hasMinimumGiftAidAddress(donorContext.mailingAddress)
    );
  }

  private belongsToResolvedDonor(
    declaration: GiftAidDeclarationRecord | undefined,
    donorId: string | undefined,
  ): boolean {
    if (!declaration?.id || !donorId) {
      return true;
    }
    return this.normalizeString(declaration.personId) === donorId;
  }

  private pruneUndefined(
    input: Record<string, unknown>,
  ): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    );
  }
}

function extractGiftAidDeclarationRecords(
  response: unknown,
): GiftAidDeclarationRecord[] {
  const candidates = extractArrayCandidate(response);
  return candidates
    .map((entry) => normalizeGiftAidDeclarationRecord(entry))
    .filter((entry): entry is GiftAidDeclarationRecord => entry !== undefined);
}

function extractGiftAidDeclarationRecord(
  response: unknown,
): GiftAidDeclarationRecord | undefined {
  const directCandidate = extractObjectCandidate(response);
  if (directCandidate) {
    const normalized = normalizeGiftAidDeclarationRecord(directCandidate);
    if (normalized) {
      return normalized;
    }
  }

  return extractGiftAidDeclarationRecords(response).at(0);
}

function extractArrayCandidate(response: unknown): unknown[] {
  if (Array.isArray(response)) {
    return response;
  }

  if (!isPlainObject(response)) {
    return [];
  }

  if (Array.isArray(response.data)) {
    return response.data;
  }

  if (isPlainObject(response.data)) {
    if (Array.isArray(response.data.giftAidDeclarations)) {
      return response.data.giftAidDeclarations;
    }
    if (Array.isArray(response.data.records)) {
      return response.data.records;
    }
  }

  return [];
}

function extractObjectCandidate(
  response: unknown,
): Record<string, unknown> | undefined {
  const responseRecord = isPlainObject(response) ? response : undefined;
  const data = isPlainObject(responseRecord?.data) ? responseRecord.data : undefined;

  if (data && isPlainObject(data.giftAidDeclaration)) {
    return data.giftAidDeclaration;
  }

  if (data && typeof data.id === 'string') {
    return data;
  }

  if (responseRecord && typeof responseRecord.id === 'string') {
    return responseRecord;
  }

  return undefined;
}

function normalizeGiftAidDeclarationRecord(
  value: unknown,
): GiftAidDeclarationRecord | undefined {
  if (!isPlainObject(value) || typeof value.id !== 'string') {
    return undefined;
  }

  const personField = value.person;
  const personId =
    typeof value.personId === 'string'
      ? value.personId
      : isPlainObject(personField) && typeof personField.id === 'string'
        ? personField.id
        : undefined;

  return {
    id: value.id,
    status: typeof value.status === 'string' ? value.status : undefined,
    statusReason:
      typeof value.statusReason === 'string' ? value.statusReason : undefined,
    declarationDate:
      typeof value.declarationDate === 'string'
        ? value.declarationDate
        : undefined,
    coverageScope:
      typeof value.coverageScope === 'string' ? value.coverageScope : undefined,
    source: typeof value.source === 'string' ? value.source : undefined,
    textVersion:
      typeof value.textVersion === 'string' ? value.textVersion : undefined,
    revokedAt: typeof value.revokedAt === 'string' ? value.revokedAt : undefined,
    notes: typeof value.notes === 'string' ? value.notes : undefined,
    personId,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : undefined,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : undefined,
  };
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
