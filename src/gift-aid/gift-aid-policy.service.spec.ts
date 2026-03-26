import { GiftAidPolicyService } from './gift-aid-policy.service';
import { GiftAidDeclarationService } from './gift-aid-declaration.service';
import { GiftAidDonorContextService } from './gift-aid-donor-context.service';
import { StructuredLoggerService } from '../logging/structured-logger.service';
import { NormalizedGiftCreatePayload } from '../gift/gift.types';

describe('GiftAidPolicyService', () => {
  let service: GiftAidPolicyService;
  let giftAidDeclarationService: {
    resolveApplicableDeclaration: jest.Mock;
    getDeclarationById: jest.Mock;
  };
  let giftAidDonorContextService: {
    resolveDonorContext: jest.Mock;
  };

  beforeEach(() => {
    const logger = {
      info: jest.fn(),
    } as unknown as StructuredLoggerService;
    giftAidDeclarationService = {
      resolveApplicableDeclaration: jest.fn(),
      getDeclarationById: jest.fn().mockResolvedValue(undefined),
    };
    giftAidDonorContextService = {
      resolveDonorContext: jest.fn().mockResolvedValue({}),
    };

    service = new GiftAidPolicyService(
      logger,
      giftAidDeclarationService as unknown as GiftAidDeclarationService,
      giftAidDonorContextService as unknown as GiftAidDonorContextService,
    );
  });

  it('normalizes staging capture fields and strips outcome fields', () => {
    const result = service.normalizeGiftAidCapture({
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      giftAidRequested: true,
      giftAidStatus: 'claimable',
      giftAidReasonCode: 'valid_declaration_present',
      giftAidDecisionSource: 'system',
      giftAidDeclarationDate: '2026-02-01',
    });

    expect(result.giftAidRequested).toBe(true);
    expect(result.giftAidStatus).toBeUndefined();
    expect(result.giftAidReasonCode).toBeUndefined();
    expect(result.giftAidDecisionSource).toBeUndefined();
    expect(result.giftAidDeclarationDate).toBe('2026-02-01');
  });

  it('preserves explicit gift aid metadata', async () => {
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftAidStatus: 'not_claimable',
      giftAidReasonCode: 'manual_review_required',
      giftAidDecisionSource: 'manual_override',
      giftAidDeclarationId: 'decl-1',
    };

    const result = await service.applyGiftAidMetadata(payload, {
      trustExistingDecision: true,
    });

    expect(result.giftAidStatus).toBe('not_claimable');
    expect(result.giftAidReasonCode).toBe('manual_review_required');
    expect(result.giftAidDecisionSource).toBe('manual_override');
    expect(result.giftAidDeclarationId).toBe('decl-1');
    expect(result.giftAidLastEvaluatedAt).toEqual(expect.any(String));
  });

  it('marks a non-individual gift as not claimable', async () => {
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      companyId: 'company-1',
      organizationName: 'Acme Foundation',
    };

    const result = await service.applyGiftAidMetadata(payload);

    expect(result.giftAidStatus).toBe('not_claimable');
    expect(result.giftAidReasonCode).toBe('non_individual_donor');
    expect(result.giftAidDecisionSource).toBe('system');
    expect(result.giftAidLastEvaluatedAt).toEqual(expect.any(String));
  });

  it('marks a donor gift with a declaration as claimable', async () => {
    giftAidDeclarationService.resolveApplicableDeclaration.mockResolvedValue({
      id: 'decl-1',
    });
    giftAidDonorContextService.resolveDonorContext.mockResolvedValue({
      donorId: 'person-1',
      firstName: 'Ada',
      lastName: 'Lovelace',
      mailingAddress: {
        line1: '12 Example Street',
        postalCode: 'SW1A 1AA',
      },
    });
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftAidDeclarationId: 'decl-1',
    };

    const result = await service.applyGiftAidMetadata(payload);

    expect(result.giftAidStatus).toBe('claimable');
    expect(result.giftAidReasonCode).toBe('valid_declaration_present');
    expect(result.giftAidDecisionSource).toBe('system');
    expect(result.giftAidDeclarationId).toBe('decl-1');
    expect(result.giftAidLastEvaluatedAt).toEqual(expect.any(String));
  });

  it('marks a declaration-backed donor gift as needs review when address is incomplete', async () => {
    giftAidDeclarationService.resolveApplicableDeclaration.mockResolvedValue({
      id: 'decl-1',
    });
    giftAidDonorContextService.resolveDonorContext.mockResolvedValue({
      donorId: 'person-1',
      firstName: 'Ada',
      lastName: 'Lovelace',
      mailingAddress: {
        line1: '12 Example Street',
      },
    });

    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftAidDeclarationId: 'decl-1',
    };

    const result = await service.applyGiftAidMetadata(payload);

    expect(result.giftAidStatus).toBe('needs_review');
    expect(result.giftAidReasonCode).toBe('donor_data_incomplete');
    expect(result.giftAidDecisionSource).toBe('system');
  });

  it('marks a donor gift with gift aid requested but no declaration as needs review', async () => {
    giftAidDeclarationService.resolveApplicableDeclaration.mockResolvedValue(
      undefined,
    );
    giftAidDonorContextService.resolveDonorContext.mockResolvedValue({
      donorId: 'person-1',
      firstName: 'Ada',
      lastName: 'Lovelace',
      mailingAddress: {
        line1: '12 Example Street',
        postalCode: 'SW1A 1AA',
      },
    });
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftAidRequested: true,
    };

    const result = await service.applyGiftAidMetadata(payload);

    expect(result.giftAidStatus).toBe('needs_review');
    expect(result.giftAidReasonCode).toBe('no_declaration_on_file');
    expect(result.giftAidDecisionSource).toBe('system');
    expect(result.giftAidLastEvaluatedAt).toEqual(expect.any(String));
  });

  it('marks a gift aid flagged payload without donor context as needs review', async () => {
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      giftAidRequested: true,
    };

    const result = await service.applyGiftAidMetadata(payload);

    expect(result.giftAidStatus).toBe('needs_review');
    expect(result.giftAidReasonCode).toBe('donor_data_incomplete');
    expect(result.giftAidDecisionSource).toBe('system');
    expect(result.giftAidLastEvaluatedAt).toEqual(expect.any(String));
  });

  it('leaves gift aid fields unset when there is no explicit or obvious determination', async () => {
    giftAidDeclarationService.resolveApplicableDeclaration.mockResolvedValue(
      undefined,
    );
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
    };

    const result = await service.applyGiftAidMetadata(payload);

    expect(result.giftAidStatus).toBeUndefined();
    expect(result.giftAidReasonCode).toBeUndefined();
    expect(result.giftAidDecisionSource).toBeUndefined();
    expect(result.giftAidLastEvaluatedAt).toBeUndefined();
  });

  it('marks an insufficient declaration as needs review', async () => {
    giftAidDeclarationService.getDeclarationById = jest.fn().mockResolvedValue({
      id: 'decl-1',
      status: 'insufficient',
      statusReason: 'donor_data_incomplete',
    });
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftAidRequested: true,
      giftAidDeclarationId: 'decl-1',
    };

    const result = await service.applyGiftAidMetadata(payload);

    expect(result.giftAidStatus).toBe('needs_review');
    expect(result.giftAidReasonCode).toBe('donor_data_incomplete');
  });

  it('flags an explicit declaration linked to a different donor', async () => {
    giftAidDeclarationService.getDeclarationById.mockResolvedValue({
      id: 'decl-1',
      personId: 'person-other',
      status: 'active',
    });
    const payload: NormalizedGiftCreatePayload = {
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftAidRequested: true,
      giftAidDeclarationId: 'decl-1',
    };

    const result = await service.applyGiftAidMetadata(payload);

    expect(result.giftAidStatus).toBe('needs_review');
    expect(result.giftAidReasonCode).toBe('declaration_donor_mismatch');
  });
});
