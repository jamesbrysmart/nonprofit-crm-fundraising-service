import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { CorrelationContractFailure } from '../twenty/correlation-contract.failure';
import { TwentyApiService } from '../twenty/twenty-api.service';
import type { MailingAddress } from '../common/mailing-address.types';

export interface PersonIdentityInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  mailingAddress?: MailingAddress;
}

export interface ExistingPersonMatch {
  personId: string;
  matchedBy: 'email' | 'name';
  confidence?: number;
  candidateIds?: string[];
}

export interface DuplicatePersonCandidates {
  candidateIds: string[];
  emailMatchedId?: string;
  fallbackId?: string;
}

export interface DuplicateLookupResult {
  candidates?: DuplicatePersonCandidates;
  error?: string;
}

@Injectable()
export class PersonIdentityService {
  private readonly logContext = PersonIdentityService.name;
  private readonly logger = new Logger(PersonIdentityService.name);

  constructor(private readonly twentyApiService: TwentyApiService) {}

  async createPerson(contactInput: PersonIdentityInput): Promise<string> {
    const contact = this.normalizeContact(contactInput);
    if (!contact.firstName || !contact.lastName) {
      throw new BadRequestException(
        'contact.firstName and contact.lastName must be provided',
      );
    }

    const personPayload: Record<string, unknown> = {
      name: {
        firstName: contact.firstName,
        lastName: contact.lastName,
      },
    };

    if (contact.email) {
      personPayload.emails = {
        primaryEmail: contact.email,
      };
    }

    if (contact.mailingAddress) {
      personPayload.mailingAddress = contact.mailingAddress;
    }

    const response = await this.twentyApiService.request(
      'POST',
      '/people',
      personPayload,
      this.logContext,
    );

    const personId = this.extractPersonId(response);
    if (!personId) {
      this.logger.error('Failed to create contact in Twenty', {
        event: 'twenty_create_person_missing_id',
        response,
      });
      throw new HttpException('Failed to create contact in Twenty', 502);
    }

    return personId;
  }

  async createPeopleBatch(
    contactInputs: PersonIdentityInput[],
  ): Promise<string[]> {
    if (!Array.isArray(contactInputs) || contactInputs.length === 0) {
      throw new BadRequestException(
        'contactInputs must include at least one record',
      );
    }

    const payload: Record<string, unknown>[] = contactInputs.map((input) =>
      this.buildPersonPayload(input),
    );

    const response = await this.twentyApiService.request(
      'POST',
      '/batch/people',
      payload,
      this.logContext,
    );

    const ids = this.extractPeopleIds(response);
    if (ids.length !== payload.length) {
      this.logger.error('Batch people create response length mismatch', {
        event: 'twenty_create_people_batch_length_mismatch',
        expected: payload.length,
        actual: ids.length,
        response,
      });
      throw new CorrelationContractFailure(
        '/batch/people',
        'response_length_mismatch',
        'Failed to create contacts in Twenty: response shape mismatch',
      );
    }

    return ids;
  }

  async findExistingPersonMatch(
    contactInput: PersonIdentityInput,
  ): Promise<ExistingPersonMatch | undefined> {
    const contact = this.normalizeContact(contactInput);
    if (!contact.firstName || !contact.lastName || !contact.email) {
      return undefined;
    }

    const candidates = await this.lookupDuplicateCandidates(contact);
    if (!candidates || candidates.candidateIds.length === 0) {
      return undefined;
    }

    if (candidates.emailMatchedId) {
      return {
        personId: candidates.emailMatchedId,
        matchedBy: 'email',
        confidence: 1,
        candidateIds: candidates.candidateIds,
      };
    }

    if (candidates.fallbackId) {
      return {
        personId: candidates.fallbackId,
        matchedBy: 'name',
        confidence: 0.5,
        candidateIds: candidates.candidateIds,
      };
    }

    return undefined;
  }

  async lookupDuplicateCandidates(
    contactInput: PersonIdentityInput,
  ): Promise<DuplicatePersonCandidates | undefined> {
    const contact = this.normalizeContact(contactInput);
    if (!contact.firstName || !contact.lastName) {
      return undefined;
    }

    const requestRecord: Record<string, unknown> = {
      name: {
        firstName: contact.firstName,
        lastName: contact.lastName,
      },
    };

    if (contact.email) {
      requestRecord.emails = {
        primaryEmail: contact.email,
      };
    }

    const requestBody: Record<string, unknown> = {
      data: [requestRecord],
    };

    this.logger.log(
      `Checking for duplicate people via /people/duplicates (email=${contact.email ?? 'n/a'})`,
      this.logContext,
    );

    try {
      const response = await this.twentyApiService.request(
        'POST',
        '/people/duplicates?depth=0',
        requestBody,
        this.logContext,
      );

      return this.extractDuplicateCandidates(response, contact.email);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'unknown error resolving person duplicates';
      this.logger.warn(
        `Failed duplicate lookup for contact email=${contact.email ?? 'n/a'}: ${message}`,
        this.logContext,
      );
      return undefined;
    }
  }

  async lookupDuplicateCandidatesBatch(
    contactInputs: PersonIdentityInput[],
  ): Promise<DuplicateLookupResult[]> {
    if (!Array.isArray(contactInputs) || contactInputs.length === 0) {
      return [];
    }

    const prepared = contactInputs.map((input) => {
      const contact = this.normalizeContact(input);
      if (!contact.firstName || !contact.lastName) {
        return {
          contact,
          requestRecord: undefined as Record<string, unknown> | undefined,
        };
      }

      const requestRecord: Record<string, unknown> = {
        name: {
          firstName: contact.firstName,
          lastName: contact.lastName,
        },
      };

      if (contact.email) {
        requestRecord.emails = {
          primaryEmail: contact.email,
        };
      }

      return { contact, requestRecord };
    });

    const payload = prepared.map((item) => item.requestRecord ?? {});
    try {
      const response = await this.twentyApiService.request(
        'POST',
        '/people/duplicates?depth=0',
        { data: payload },
        this.logContext,
      );

      const data =
        response && typeof response === 'object'
          ? (response as Record<string, unknown>).data
          : undefined;
      const entries: unknown[] = Array.isArray(data) ? data : [];

      return prepared.map((item, index) => {
        if (!item.requestRecord) {
          return {};
        }

        if (index >= entries.length) {
          return {
            error: 'duplicate_lookup_result_missing',
          };
        }

        const entry = entries[index];
        const candidates = this.extractDuplicateCandidatesFromEntry(
          entry,
          item.contact.email,
        );
        return {
          candidates: candidates ?? { candidateIds: [] },
        };
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'unknown error resolving person duplicates';
      return prepared.map((item) =>
        item.requestRecord ? { error: message } : {},
      );
    }
  }

  private extractDuplicateCandidates(
    response: unknown,
    email?: string,
  ): DuplicatePersonCandidates | undefined {
    if (!response || typeof response !== 'object') {
      return undefined;
    }

    const data = (response as Record<string, unknown>).data;
    if (!Array.isArray(data) || data.length === 0) {
      return undefined;
    }

    const normalizedEmail = email?.trim().toLowerCase();
    const candidateIds = new Set<string>();
    let emailMatchedId: string | undefined;
    let fallbackId: string | undefined;

    for (const entry of data) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }

      const duplicates = (entry as Record<string, unknown>).personDuplicates;
      if (!Array.isArray(duplicates) || duplicates.length === 0) {
        continue;
      }

      for (const duplicate of duplicates) {
        if (!duplicate || typeof duplicate !== 'object') {
          continue;
        }

        const duplicateId = (duplicate as Record<string, unknown>).id;
        if (
          typeof duplicateId !== 'string' ||
          duplicateId.trim().length === 0
        ) {
          continue;
        }

        const normalizedId = duplicateId.trim();
        candidateIds.add(normalizedId);

        if (!fallbackId) {
          fallbackId = normalizedId;
        }

        if (!normalizedEmail) {
          continue;
        }

        const duplicateEmails = (duplicate as Record<string, unknown>).emails;
        if (!duplicateEmails || typeof duplicateEmails !== 'object') {
          continue;
        }

        const primaryEmail = (duplicateEmails as Record<string, unknown>)
          .primaryEmail;
        if (
          typeof primaryEmail === 'string' &&
          primaryEmail.trim().toLowerCase() === normalizedEmail
        ) {
          emailMatchedId = normalizedId;
          break;
        }
      }

      if (emailMatchedId) {
        break;
      }
    }

    if (candidateIds.size === 0) {
      return undefined;
    }

    return {
      candidateIds: Array.from(candidateIds),
      emailMatchedId,
      fallbackId,
    };
  }

  private extractDuplicateCandidatesFromEntry(
    entry: unknown,
    email?: string,
  ): DuplicatePersonCandidates | undefined {
    const wrapped = {
      data: [entry],
    };
    return this.extractDuplicateCandidates(wrapped, email);
  }

  private normalizeContact(
    contactInput: PersonIdentityInput,
  ): PersonIdentityInput {
    return {
      firstName: this.normalizeOptionalString(contactInput.firstName),
      lastName: this.normalizeOptionalString(contactInput.lastName),
      email: this.normalizeOptionalString(contactInput.email),
      mailingAddress: this.normalizeAddress(contactInput.mailingAddress),
    };
  }

  private buildPersonPayload(
    contactInput: PersonIdentityInput,
  ): Record<string, unknown> {
    const contact = this.normalizeContact(contactInput);
    if (!contact.firstName || !contact.lastName) {
      throw new BadRequestException(
        'contact.firstName and contact.lastName must be provided',
      );
    }

    const personPayload: Record<string, unknown> = {
      name: {
        firstName: contact.firstName,
        lastName: contact.lastName,
      },
    };

    if (contact.email) {
      personPayload.emails = {
        primaryEmail: contact.email,
      };
    }

    return personPayload;
  }

  private normalizeOptionalString(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private normalizeAddress(value: unknown): MailingAddress | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    const address = value as Record<string, unknown>;
    const normalized: MailingAddress = {};
    for (const key of [
      'line1',
      'line2',
      'city',
      'region',
      'postalCode',
      'country',
      'type',
    ] as const) {
      const raw = address[key];
      if (typeof raw !== 'string') {
        continue;
      }
      const trimmed = raw.trim();
      if (trimmed.length > 0) {
        normalized[key] = trimmed;
      }
    }

    return Object.keys(normalized).length > 0 ? normalized : undefined;
  }

  private extractPersonId(response: unknown): string | undefined {
    if (!response || typeof response !== 'object') {
      return undefined;
    }

    const data = (response as Record<string, unknown>).data;
    if (!data || typeof data !== 'object') {
      return undefined;
    }

    const createPerson = (data as Record<string, unknown>).createPerson;
    if (!createPerson || typeof createPerson !== 'object') {
      return undefined;
    }

    const directId = (createPerson as Record<string, unknown>).id;
    if (typeof directId === 'string' && directId.trim().length > 0) {
      return directId.trim();
    }

    const nestedPerson = (createPerson as Record<string, unknown>).person;
    if (!nestedPerson || typeof nestedPerson !== 'object') {
      return undefined;
    }

    const nestedId = (nestedPerson as Record<string, unknown>).id;
    if (typeof nestedId === 'string' && nestedId.trim().length > 0) {
      return nestedId.trim();
    }

    return undefined;
  }

  private extractPeopleIds(response: unknown): string[] {
    if (!response || typeof response !== 'object') {
      return [];
    }

    const data = (response as Record<string, unknown>).data;
    if (!data || typeof data !== 'object') {
      return [];
    }

    const createPeople = (data as Record<string, unknown>).createPeople;
    if (!Array.isArray(createPeople)) {
      return [];
    }

    const ids: string[] = [];
    for (const record of createPeople) {
      if (!record || typeof record !== 'object') {
        continue;
      }
      const directId = (record as Record<string, unknown>).id;
      if (typeof directId === 'string' && directId.trim().length > 0) {
        ids.push(directId.trim());
        continue;
      }

      const nestedPerson = (record as Record<string, unknown>).person;
      if (!nestedPerson || typeof nestedPerson !== 'object') {
        continue;
      }
      const nestedId = (nestedPerson as Record<string, unknown>).id;
      if (typeof nestedId === 'string' && nestedId.trim().length > 0) {
        ids.push(nestedId.trim());
      }
    }

    return ids;
  }
}
