import { HouseholdMemberRecord, MailingAddress, PersonRecord } from '../../api';

export type HouseholdMode = 'choose' | 'search' | 'create';

export type AddressFormState = {
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  type: string;
};

export const emptyAddressForm: AddressFormState = {
  line1: '',
  line2: '',
  city: '',
  region: '',
  postalCode: '',
  country: '',
  type: '',
};

export const addressFormFromRecord = (
  address?: MailingAddress | null,
): AddressFormState => ({
  line1: address?.line1 ?? '',
  line2: address?.line2 ?? '',
  city: address?.city ?? '',
  region: address?.region ?? '',
  postalCode: address?.postalCode ?? '',
  country: address?.country ?? '',
  type: address?.type ?? '',
});

export const mailingAddressFromForm = (
  form: AddressFormState,
): MailingAddress | null => {
  const entries = Object.entries(form)
    .map(([key, value]) => [key, value.trim()] as const)
    .filter(([, value]) => value.length > 0);

  if (entries.length === 0) {
    return null;
  }

  return Object.fromEntries(entries) as MailingAddress;
};

export const formatMemberName = (member: HouseholdMemberRecord): string =>
  member.fullName ||
  [member.firstName, member.lastName].filter(Boolean).join(' ').trim() ||
  member.email ||
  member.id;

export const buildEnvelopeName = (person?: PersonRecord | null): string => {
  if (!person) {
    return '';
  }
  if (person.fullName) {
    return person.fullName;
  }
  const name = [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
  return name.length > 0 ? name : '';
};

export const formatAddressSummary = (
  address?: MailingAddress | null,
): string => {
  if (!address) {
    return 'No mailing address recorded.';
  }

  return [
    address.line1,
    address.line2,
    [address.city, address.region].filter(Boolean).join(', '),
    address.postalCode,
    address.country,
  ]
    .filter(Boolean)
    .join(', ');
};
