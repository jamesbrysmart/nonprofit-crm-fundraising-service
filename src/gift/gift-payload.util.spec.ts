import { buildTwentyGiftPayload } from './gift-payload.util';

describe('buildTwentyGiftPayload', () => {
  it('preserves optional attribution fields when present', () => {
    const payload = {
      amount: { currencyCode: 'GBP', amountMicros: 25_000_000 },
      donorId: 'person-1',
      fundId: 'fund-123',
      appealId: 'appeal-456',
      appealSegmentId: 'segment-789',
      trackingCodeId: 'track-001',
      giftAidRequested: true,
      giftAidDeclarationCaptured: true,
      giftAidDeclarationDate: '2025-01-15',
      giftAidCoverageScope: 'past_and_future',
      giftAidDeclarationSource: 'online_form',
      giftAidTextVersion: 'v1',
      expectedAt: '2025-02-02',
      giftDate: '2025-02-01',
    };

    const result = buildTwentyGiftPayload(payload);

    expect(result).toMatchObject({
      giftDate: '2025-02-01',
      fundId: 'fund-123',
      appealId: 'appeal-456',
      appealSegmentId: 'segment-789',
      trackingCodeId: 'track-001',
      expectedAt: '2025-02-02',
    });
    expect(result).not.toHaveProperty('giftAidRequested');
    expect(result).not.toHaveProperty('giftAidDeclarationCaptured');
    expect(result).not.toHaveProperty('giftAidDeclarationDate');
    expect(result).not.toHaveProperty('giftAidCoverageScope');
    expect(result).not.toHaveProperty('giftAidDeclarationSource');
    expect(result).not.toHaveProperty('giftAidTextVersion');
    expect(result).toHaveProperty('amount');
    expect(result.amount).toEqual({
      amountMicros: 25_000_000,
      currencyCode: 'GBP',
    });
  });
});
