import { GiftAidDonorContextService } from './gift-aid-donor-context.service';
import { TwentyApiService } from '../twenty/twenty-api.service';

describe('GiftAidDonorContextService', () => {
  let service: GiftAidDonorContextService;
  let twentyApiService: jest.Mocked<TwentyApiService>;

  beforeEach(() => {
    twentyApiService = {
      request: jest.fn(),
    } as unknown as jest.Mocked<TwentyApiService>;

    service = new GiftAidDonorContextService(twentyApiService);
  });

  it('uses payload donor context when no donor id exists', async () => {
    const result = await service.resolveDonorContext({
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorFirstName: 'Ada',
      donorLastName: 'Lovelace',
      donorAddress: {
        line1: '12 Example Street',
        postalCode: 'SW1A 1AA',
      },
    });

    expect(result).toEqual({
      donorId: undefined,
      firstName: 'Ada',
      lastName: 'Lovelace',
      mailingAddress: {
        line1: '12 Example Street',
        postalCode: 'SW1A 1AA',
      },
    });
    expect(twentyApiService.request).not.toHaveBeenCalled();
  });

  it('prefers donor data fetched from Twenty when donor id exists', async () => {
    twentyApiService.request.mockResolvedValue({
      data: {
        person: {
          id: 'person-1',
          name: { firstName: 'Ada', lastName: 'Lovelace' },
          mailingAddress: {
            line1: '12 Example Street',
            postalCode: 'SW1A 1AA',
          },
        },
      },
    });

    const result = await service.resolveDonorContext({
      amount: { amountMicros: 10_000_000, currencyCode: 'GBP' },
      donorId: 'person-1',
    });

    expect(result).toEqual({
      donorId: 'person-1',
      firstName: 'Ada',
      lastName: 'Lovelace',
      mailingAddress: {
        line1: '12 Example Street',
        postalCode: 'SW1A 1AA',
      },
    });
    expect(twentyApiService.request).toHaveBeenCalledWith(
      'GET',
      '/people/person-1',
      undefined,
      GiftAidDonorContextService.name,
    );
  });
});
