import {
  validateCreateFundPayload,
  validateUpdateFundPayload,
} from './fund.validation';

describe('fund.validation', () => {
  describe('validateCreateFundPayload', () => {
    it('requires a name', () => {
      expect(() => validateCreateFundPayload({})).toThrow(
        'name must be a string',
      );
      expect(() => validateCreateFundPayload({ name: '   ' })).toThrow(
        'name is required',
      );
    });

    it('normalizes optional fields', () => {
      const payload = validateCreateFundPayload({
        name: ' Clean Rivers Fund ',
        code: ' CRF ',
        description: ' Restricted environmental work ',
        isActive: true,
      });

      expect(payload).toEqual({
        name: 'Clean Rivers Fund',
        code: 'CRF',
        description: 'Restricted environmental work',
        isActive: true,
      });
    });
  });

  describe('validateUpdateFundPayload', () => {
    it('requires at least one field', () => {
      expect(() => validateUpdateFundPayload({})).toThrow(
        'At least one fund field must be provided',
      );
    });

    it('allows nulling optional fields', () => {
      const payload = validateUpdateFundPayload({
        code: null,
        description: null,
        isActive: null,
      });

      expect(payload).toEqual({
        code: null,
        description: null,
        isActive: null,
      });
    });
  });
});
