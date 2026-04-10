import { GiftAidDeclarationService } from './gift-aid-declaration.service';
import { TwentyApiService } from '../twenty/twenty-api.service';
import { GiftAidDonorContextService } from './gift-aid-donor-context.service';

describe('GiftAidDeclarationService', () => {
  let service: GiftAidDeclarationService;
  let twentyApiService: jest.Mocked<TwentyApiService>;
  let giftAidDonorContextService: jest.Mocked<GiftAidDonorContextService>;

  beforeEach(() => {
    twentyApiService = {
      request: jest.fn(),
    } as unknown as jest.Mocked<TwentyApiService>;
    giftAidDonorContextService = {
      resolveDonorContext: jest.fn(),
    } as unknown as jest.Mocked<GiftAidDonorContextService>;

    service = new GiftAidDeclarationService(
      twentyApiService,
      giftAidDonorContextService,
    );
  });

  it('returns an explicit declaration when it is applicable', async () => {
    twentyApiService.request.mockResolvedValue({
      data: {
        giftAidDeclaration: {
          id: 'decl-1',
          personId: 'person-1',
          status: 'active',
          declarationDate: '2026-01-01',
        },
      },
    });

    const result = await service.resolveApplicableDeclaration({
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftAidDeclarationId: 'decl-1',
      giftDate: '2026-02-01',
    });

    expect(result?.id).toBe('decl-1');
    expect(twentyApiService.request).toHaveBeenCalledWith(
      'GET',
      '/giftAidDeclarations/decl-1',
      undefined,
      GiftAidDeclarationService.name,
    );
  });

  it('returns undefined for an explicit declaration that is not applicable', async () => {
    twentyApiService.request.mockResolvedValue({
      data: {
        giftAidDeclaration: {
          id: 'decl-1',
          status: 'revoked',
          declarationDate: '2026-01-01',
        },
      },
    });

    const result = await service.resolveApplicableDeclaration({
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftAidDeclarationId: 'decl-1',
    });

    expect(result).toBeUndefined();
  });

  it('finds the most recent applicable declaration for a donor', async () => {
    twentyApiService.request.mockResolvedValue({
      data: {
        giftAidDeclarations: [
          {
            id: 'decl-older',
            status: 'active',
            declarationDate: '2026-01-01',
          },
          {
            id: 'decl-newer',
            status: 'active',
            declarationDate: '2026-02-01',
          },
        ],
      },
    });

    const result = await service.resolveApplicableDeclaration({
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftDate: '2026-02-15',
    });

    expect(result?.id).toBe('decl-newer');
    const [, path] = twentyApiService.request.mock.calls[0];
    const decodedPath = decodeURIComponent(path as string);

    expect(twentyApiService.request).toHaveBeenCalledWith(
      'GET',
      expect.stringContaining('/giftAidDeclarations?'),
      undefined,
      GiftAidDeclarationService.name,
    );
    expect(decodedPath).toContain('limit=100');
    expect(decodedPath).toContain('filter=person.id[eq]:"person-1"');
  });

  it('allows historical coverage to support older gifts', async () => {
    twentyApiService.request.mockResolvedValue({
      data: {
        giftAidDeclarations: [
          {
            id: 'decl-1',
            status: 'active',
            declarationDate: '2026-02-01',
            coverageScope: 'past_and_future',
          },
        ],
      },
    });

    const result = await service.resolveApplicableDeclaration({
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftDate: '2026-01-15',
    });

    expect(result?.id).toBe('decl-1');
  });

  it('creates an insufficient declaration when donor data is incomplete', async () => {
    giftAidDonorContextService.resolveDonorContext.mockResolvedValue({
      donorId: 'person-1',
      firstName: 'Ada',
      lastName: 'Lovelace',
      mailingAddress: {
        line1: '12 Example Street',
      },
    });
    twentyApiService.request.mockResolvedValue({
      data: {
        giftAidDeclaration: {
          id: 'decl-1',
          status: 'insufficient',
          statusReason: 'donor_data_incomplete',
        },
      },
    });

    const result = await service.ensureDeclarationForPayload({
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
      giftAidRequested: true,
      giftAidDeclarationCaptured: true,
    });

    expect(result.giftAidDeclarationId).toBe('decl-1');
    expect(twentyApiService.request).toHaveBeenCalledWith(
      'POST',
      '/giftAidDeclarations',
      expect.objectContaining({
        personId: 'person-1',
        status: 'insufficient',
        statusReason: 'donor_data_incomplete',
      }),
      GiftAidDeclarationService.name,
    );
  });
});
