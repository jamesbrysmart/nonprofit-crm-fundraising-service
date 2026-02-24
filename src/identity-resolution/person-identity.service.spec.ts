import { HttpException } from '@nestjs/common';
import { CorrelationContractFailure } from '../twenty/correlation-contract.failure';
import { TwentyApiService } from '../twenty/twenty-api.service';
import { PersonIdentityService } from './person-identity.service';

describe('PersonIdentityService', () => {
  let service: PersonIdentityService;
  let twentyApiService: jest.Mocked<TwentyApiService>;
  let twentyRequestMock: jest.Mock;

  beforeEach(() => {
    twentyRequestMock = jest.fn();
    twentyApiService = {
      request: twentyRequestMock,
    } as unknown as jest.Mocked<TwentyApiService>;

    service = new PersonIdentityService(twentyApiService);
  });

  it('returns exact email match from duplicate candidates', async () => {
    twentyRequestMock.mockResolvedValue({
      data: [
        {
          personDuplicates: [
            {
              id: 'person-1',
              emails: { primaryEmail: 'alex@example.com' },
            },
            {
              id: 'person-2',
              emails: { primaryEmail: 'other@example.com' },
            },
          ],
        },
      ],
    });

    const match = await service.findExistingPersonMatch({
      firstName: 'Alex',
      lastName: 'Stone',
      email: 'alex@example.com',
    });

    expect(match).toEqual({
      personId: 'person-1',
      matchedBy: 'email',
      confidence: 1,
      candidateIds: ['person-1'],
    });
  });

  it('returns fallback name match when no exact email match exists', async () => {
    twentyApiService.request.mockResolvedValue({
      data: [
        {
          personDuplicates: [
            {
              id: 'person-9',
              emails: { primaryEmail: 'another@example.com' },
            },
          ],
        },
      ],
    });

    const match = await service.findExistingPersonMatch({
      firstName: 'Jamie',
      lastName: 'Lee',
      email: 'jamie@example.com',
    });

    expect(match).toEqual({
      personId: 'person-9',
      matchedBy: 'name',
      confidence: 0.5,
      candidateIds: ['person-9'],
    });
  });

  it('returns undefined when identity input is incomplete', async () => {
    const match = await service.findExistingPersonMatch({
      firstName: 'Taylor',
      lastName: '',
      email: 'taylor@example.com',
    });

    expect(match).toBeUndefined();
    expect(twentyRequestMock).not.toHaveBeenCalled();
  });

  it('creates person and returns id from direct create response', async () => {
    twentyRequestMock.mockResolvedValue({
      data: {
        createPerson: {
          id: 'person-created-1',
        },
      },
    });

    const id = await service.createPerson({
      firstName: 'Robin',
      lastName: 'King',
      email: 'robin@example.com',
    });

    expect(id).toBe('person-created-1');
    expect(twentyRequestMock).toHaveBeenCalledWith(
      'POST',
      '/people',
      expect.objectContaining({
        name: { firstName: 'Robin', lastName: 'King' },
      }),
      expect.any(String),
    );
  });

  it('throws when create person response has no id', async () => {
    twentyRequestMock.mockResolvedValue({
      data: {
        createPerson: {},
      },
    });

    await expect(
      service.createPerson({
        firstName: 'No',
        lastName: 'Id',
      }),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('creates people in batch and returns ids', async () => {
    twentyApiService.request.mockResolvedValue({
      data: {
        createPeople: [{ id: 'person-1' }, { id: 'person-2' }],
      },
    });

    const ids = await service.createPeopleBatch([
      {
        firstName: 'Ava',
        lastName: 'Stone',
        email: 'ava@example.com',
      },
      {
        firstName: 'Liam',
        lastName: 'King',
      },
    ]);

    expect(ids).toEqual(['person-1', 'person-2']);
    expect(twentyRequestMock).toHaveBeenCalledWith(
      'POST',
      '/batch/people',
      expect.any(Array),
      expect.any(String),
    );
  });

  it('throws when batch create response length does not match request', async () => {
    twentyApiService.request.mockResolvedValue({
      data: {
        createPeople: [{ id: 'person-1' }],
      },
    });

    await expect(
      service.createPeopleBatch([
        {
          firstName: 'Ava',
          lastName: 'Stone',
        },
        {
          firstName: 'Liam',
          lastName: 'King',
        },
      ]),
    ).rejects.toBeInstanceOf(CorrelationContractFailure);
  });

  it('looks up duplicate candidates in batch with per-row results', async () => {
    twentyApiService.request.mockResolvedValue({
      data: [
        {
          personDuplicates: [
            {
              id: 'person-1',
              emails: { primaryEmail: 'ava@example.com' },
            },
          ],
        },
        {
          personDuplicates: [],
        },
      ],
    });

    const results = await service.lookupDuplicateCandidatesBatch([
      {
        firstName: 'Ava',
        lastName: 'Stone',
        email: 'ava@example.com',
      },
      {
        firstName: 'Liam',
        lastName: 'King',
      },
    ]);

    expect(results).toEqual([
      {
        candidates: {
          candidateIds: ['person-1'],
          emailMatchedId: 'person-1',
          fallbackId: 'person-1',
        },
      },
      {
        candidates: {
          candidateIds: [],
        },
      },
    ]);
  });

  it('returns per-row lookup errors when batch duplicate lookup fails', async () => {
    twentyApiService.request.mockRejectedValue(
      new Error('duplicate lookup failed'),
    );

    const results = await service.lookupDuplicateCandidatesBatch([
      {
        firstName: 'Ava',
        lastName: 'Stone',
      },
      {
        firstName: 'Liam',
        lastName: 'King',
      },
    ]);

    expect(results).toEqual([
      { error: 'duplicate lookup failed' },
      { error: 'duplicate lookup failed' },
    ]);
  });

  it('returns explicit error when duplicate lookup response entry is missing', async () => {
    twentyApiService.request.mockResolvedValue({
      data: [
        {
          personDuplicates: [],
        },
      ],
    });

    const results = await service.lookupDuplicateCandidatesBatch([
      {
        firstName: 'Ava',
        lastName: 'Stone',
      },
      {
        firstName: 'Liam',
        lastName: 'King',
      },
    ]);

    expect(results).toEqual([
      {
        candidates: {
          candidateIds: [],
        },
      },
      {
        error: 'duplicate_lookup_result_missing',
      },
    ]);
  });
});
