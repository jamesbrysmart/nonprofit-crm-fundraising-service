import { GiftCreatePayload } from '../../api';
import type { GiftFormState } from '../../hooks/useManualGiftEntryController';

export function buildGiftPayload(
  state: GiftFormState,
  existingContactId?: string,
  giftBatchId?: string,
): GiftCreatePayload {
  const amountValue = Number.parseFloat(state.amountValue);
  if (Number.isNaN(amountValue)) {
    throw new Error('Amount must be numeric');
  }

  const contactFirstName = state.contactFirstName.trim();
  const contactLastName = state.contactLastName.trim();
  const contactEmail = state.contactEmail.trim();
  const companyId = state.companyId.trim();

  const payload: GiftCreatePayload = {
    amount: {
      currencyCode: state.currencyCode,
      amountMicros: Math.round(amountValue * 1_000_000),
    },
    giftDate: state.giftDate,
    name: state.giftName.trim() || undefined,
  };

  if (giftBatchId && giftBatchId.trim().length > 0) {
    payload.giftBatchId = giftBatchId.trim();
  }

  const appealId = state.appealId.trim();
  if (appealId.length > 0) {
    payload.appealId = appealId;
  }
  const fundId = state.fundId.trim();
  if (fundId.length > 0) {
    payload.fundId = fundId;
  }

  const intent = state.giftIntent;
  if (intent && intent !== 'standard') {
    payload.giftIntent = intent;
  }

  const trimmedOpportunityId = state.opportunityId.trim();
  if (trimmedOpportunityId.length > 0) {
    payload.opportunityId = trimmedOpportunityId;
  }

  if (state.isInKind || intent === 'corporateInKind') {
    payload.isInKind = state.isInKind || intent === 'corporateInKind';
    const description = state.inKindDescription.trim();
    if (description.length > 0) {
      payload.inKindDescription = description;
    }
    const estimatedValueInput = state.estimatedValue.trim();
    if (estimatedValueInput.length > 0) {
      const estimatedNumber = Number.parseFloat(estimatedValueInput);
      if (Number.isNaN(estimatedNumber)) {
        throw new Error('Estimated value must be numeric');
      }
      payload.estimatedValue = estimatedNumber;
    }
  }

  if (companyId.length > 0) {
    payload.companyId = companyId;
  }

  if (existingContactId) {
    return {
      ...payload,
      contactId: existingContactId,
    };
  }

  if (contactFirstName.length > 0 && contactLastName.length > 0) {
    return {
      ...payload,
      contact: {
        firstName: contactFirstName,
        lastName: contactLastName,
        ...(contactEmail.length > 0 ? { email: contactEmail } : {}),
      },
    };
  }

  return payload;
}
