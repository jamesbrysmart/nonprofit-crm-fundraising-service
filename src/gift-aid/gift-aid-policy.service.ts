import { Injectable } from '@nestjs/common';
import type { MailingAddress } from '../common/mailing-address.types';
import { hasMinimumGiftAidAddress } from '../common/mailing-address.util';
import { StructuredLoggerService } from '../logging/structured-logger.service';
import { NormalizedGiftCreatePayload } from '../gift/gift.types';
import { GiftAidDeclarationService } from './gift-aid-declaration.service';
import { GiftAidDonorContextService } from './gift-aid-donor-context.service';

type GiftAidStatus = 'claimable' | 'not_claimable' | 'needs_review';
type GiftAidDecisionSource = 'system' | 'manual_override';
type GiftAidDecision = {
  status: GiftAidStatus;
  reasonCode: string;
};

@Injectable()
export class GiftAidPolicyService {
  constructor(
    private readonly logger: StructuredLoggerService,
    private readonly giftAidDeclarationService: GiftAidDeclarationService,
    private readonly giftAidDonorContextService: GiftAidDonorContextService,
  ) {}

  normalizeGiftAidCapture(
    payload: NormalizedGiftCreatePayload,
  ): NormalizedGiftCreatePayload {
    const clone: NormalizedGiftCreatePayload = { ...payload };

    const normalizedRequested = this.normalizeBoolean(clone.giftAidRequested);
    if (normalizedRequested !== undefined) {
      clone.giftAidRequested = normalizedRequested;
    } else {
      delete clone.giftAidRequested;
    }

    const declarationCaptured = this.normalizeBoolean(
      clone.giftAidDeclarationCaptured,
    );
    if (declarationCaptured !== undefined) {
      clone.giftAidDeclarationCaptured = declarationCaptured;
    } else {
      delete clone.giftAidDeclarationCaptured;
    }

    this.assignNormalizedString(
      clone,
      'giftAidDeclarationDate',
      clone.giftAidDeclarationDate,
    );
    this.assignNormalizedString(
      clone,
      'giftAidCoverageScope',
      clone.giftAidCoverageScope,
    );
    this.assignNormalizedString(
      clone,
      'giftAidDeclarationSource',
      clone.giftAidDeclarationSource,
    );
    this.assignNormalizedString(
      clone,
      'giftAidTextVersion',
      clone.giftAidTextVersion,
    );
    this.assignNormalizedString(
      clone,
      'giftAidDeclarationId',
      clone.giftAidDeclarationId,
    );

    delete clone.giftAidStatus;
    delete clone.giftAidReasonCode;
    delete clone.giftAidDecisionSource;
    delete clone.giftAidLastEvaluatedAt;

    return clone;
  }

  async applyGiftAidMetadata(
    payload: NormalizedGiftCreatePayload,
    options?: { trustExistingDecision?: boolean },
  ): Promise<NormalizedGiftCreatePayload> {
    const explicitStatus = this.normalizeStatus(payload.giftAidStatus);
    const explicitReasonCode = this.normalizeString(payload.giftAidReasonCode);
    const explicitDecisionSource = this.normalizeDecisionSource(
      payload.giftAidDecisionSource,
    );
    const clone = this.normalizeGiftAidCapture(payload);
    const trustExistingDecision = options?.trustExistingDecision === true;

    let evaluatedStatus = trustExistingDecision ? explicitStatus : undefined;
    let evaluatedReasonCode = trustExistingDecision
      ? explicitReasonCode
      : undefined;
    let evaluatedDecisionSource = trustExistingDecision
      ? explicitDecisionSource
      : undefined;

    // Keep Gift Aid decisions inside this bounded layer so core donation
    // processing does not absorb Gift Aid-specific policy. The first pass is
    // intentionally conservative and only derives obvious outcomes.
    if (!evaluatedStatus) {
      const derivedDecision = await this.deriveDecision(clone);
      if (derivedDecision) {
        evaluatedStatus = derivedDecision.status;
        evaluatedReasonCode ??= derivedDecision.reasonCode;
        evaluatedDecisionSource = 'system';
      }
    }

    if (evaluatedStatus) {
      clone.giftAidStatus = evaluatedStatus;
    } else {
      delete clone.giftAidStatus;
    }

    if (evaluatedReasonCode) {
      clone.giftAidReasonCode = evaluatedReasonCode;
    } else {
      delete clone.giftAidReasonCode;
    }

    if (evaluatedDecisionSource) {
      clone.giftAidDecisionSource = evaluatedDecisionSource;
    } else if (clone.giftAidStatus) {
      clone.giftAidDecisionSource = 'system';
    } else {
      delete clone.giftAidDecisionSource;
    }

    if (clone.giftAidStatus) {
      clone.giftAidLastEvaluatedAt = new Date().toISOString();
    } else {
      delete clone.giftAidLastEvaluatedAt;
    }

    this.logger.info(
      'Applied Gift Aid metadata for gift payload',
      {
        event: 'gift_aid_policy_evaluated',
        giftAidRequested: clone.giftAidRequested,
        giftAidStatus: clone.giftAidStatus,
        giftAidReasonCode: clone.giftAidReasonCode,
        giftAidDecisionSource: clone.giftAidDecisionSource,
        hasDeclarationId: Boolean(clone.giftAidDeclarationId),
      },
      GiftAidPolicyService.name,
    );

    return clone;
  }

  private async deriveDecision(
    payload: NormalizedGiftCreatePayload,
  ): Promise<GiftAidDecision | undefined> {
    const donorContext =
      await this.giftAidDonorContextService.resolveDonorContext(payload);
    const hasDonor = this.normalizeString(donorContext.donorId) !== undefined;
    const hasCompany = this.normalizeString(payload.companyId) !== undefined;
    const hasOrganizationName =
      this.normalizeString(payload.organizationName) !== undefined;
    const hasIndividualName =
      this.normalizeString(donorContext.firstName) !== undefined &&
      this.normalizeString(donorContext.lastName) !== undefined;
    const hasSufficientAddress = this.hasSufficientHomeAddress(
      donorContext.mailingAddress,
    );

    if (!hasDonor && (hasCompany || hasOrganizationName)) {
      return {
        status: 'not_claimable',
        reasonCode: 'non_individual_donor',
      };
    }

    const explicitDeclarationId = this.normalizeString(payload.giftAidDeclarationId);
    if (explicitDeclarationId) {
      const explicitDeclaration =
        await this.giftAidDeclarationService.getDeclarationById(
          explicitDeclarationId,
        );
      const donorId = this.normalizeString(payload.donorId);
      if (
        donorId &&
        explicitDeclaration?.personId &&
        this.normalizeString(explicitDeclaration.personId) !== donorId
      ) {
        return {
          status: 'needs_review',
          reasonCode: 'declaration_donor_mismatch',
        };
      }
      if (explicitDeclaration?.status === 'insufficient') {
        return {
          status: 'needs_review',
          reasonCode:
            this.normalizeString(explicitDeclaration.statusReason) ??
            'declaration_insufficient',
        };
      }
    }

    const declaration =
      await this.giftAidDeclarationService.resolveApplicableDeclaration(payload);

    if (declaration?.id) {
      payload.giftAidDeclarationId = declaration.id;
      if (!hasIndividualName || !hasSufficientAddress) {
        return {
          status: 'needs_review',
          reasonCode: 'donor_data_incomplete',
        };
      }
      return {
        status: 'claimable',
        reasonCode: 'valid_declaration_present',
      };
    }

    if (payload.giftAidRequested === true) {
      if (hasDonor || hasIndividualName) {
        return {
          status: 'needs_review',
          reasonCode: 'no_declaration_on_file',
        };
      }

      return {
        status: 'needs_review',
        reasonCode: 'donor_data_incomplete',
      };
    }

    return undefined;
  }

  private normalizeStatus(value: unknown): GiftAidStatus | undefined {
    return value === 'claimable' ||
      value === 'not_claimable' ||
      value === 'needs_review'
      ? value
      : undefined;
  }

  private normalizeDecisionSource(
    value: unknown,
  ): GiftAidDecisionSource | undefined {
    return value === 'system' || value === 'manual_override'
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

  private normalizeBoolean(value: unknown): boolean | undefined {
    return typeof value === 'boolean' ? value : undefined;
  }

  private assignNormalizedString(
    payload: NormalizedGiftCreatePayload,
    key:
      | 'giftAidDeclarationDate'
      | 'giftAidCoverageScope'
      | 'giftAidDeclarationSource'
      | 'giftAidTextVersion'
      | 'giftAidDeclarationId',
    value: unknown,
  ): void {
    const normalized = this.normalizeString(value);
    if (normalized) {
      payload[key] = normalized;
    } else {
      delete payload[key];
    }
  }

  private hasSufficientHomeAddress(address: unknown): boolean {
    return hasMinimumGiftAidAddress(
      address &&
        typeof address === 'object' &&
        !Array.isArray(address)
        ? (address as MailingAddress)
        : undefined,
    );
  }
}
