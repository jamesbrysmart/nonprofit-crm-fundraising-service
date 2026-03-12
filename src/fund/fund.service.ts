import { BadRequestException, Injectable } from '@nestjs/common';
import { stringifyQueryValue } from '../common/query-string.utils';
import { TwentyApiService } from '../twenty/twenty-api.service';
import {
  ensureCreateFundResponse,
  ensureFundListResponse,
  ensureGetFundResponse,
  ensureUpdateFundResponse,
  validateCreateFundPayload,
  validateUpdateFundPayload,
} from './fund.validation';

@Injectable()
export class FundService {
  private readonly logContext = FundService.name;

  constructor(private readonly twentyApiService: TwentyApiService) {}

  async listFunds(query: Record<string, unknown>): Promise<unknown> {
    const path = this.buildPath('/funds', query ?? {});
    const response = await this.twentyApiService.request(
      'GET',
      path,
      undefined,
      this.logContext,
    );
    ensureFundListResponse(response);
    return response;
  }

  async getFund(id: string, query: Record<string, unknown>): Promise<unknown> {
    const normalizedId = this.normalizeId(id, 'id');
    const basePath = `/funds/${encodeURIComponent(normalizedId)}`;
    const path = this.buildPath(basePath, query ?? {});
    const response = await this.twentyApiService.request(
      'GET',
      path,
      undefined,
      this.logContext,
    );
    ensureGetFundResponse(response);
    return response;
  }

  async createFund(payload: unknown): Promise<unknown> {
    const sanitizedPayload = validateCreateFundPayload(payload);
    const response = await this.twentyApiService.request(
      'POST',
      '/funds',
      sanitizedPayload,
      this.logContext,
    );
    ensureCreateFundResponse(response);
    return response;
  }

  async updateFund(id: string, payload: unknown): Promise<unknown> {
    const normalizedId = this.normalizeId(id, 'id');
    const sanitizedPayload = validateUpdateFundPayload(payload);
    const response = await this.twentyApiService.request(
      'PATCH',
      `/funds/${encodeURIComponent(normalizedId)}`,
      sanitizedPayload,
      this.logContext,
    );
    ensureUpdateFundResponse(response);
    return response;
  }

  private normalizeId(id: string, fieldName: string): string {
    if (typeof id !== 'string') {
      throw new BadRequestException(`${fieldName} must be a string`);
    }
    const trimmed = id.trim();
    if (trimmed.length === 0) {
      throw new BadRequestException(`${fieldName} must not be empty`);
    }
    return trimmed;
  }

  private buildPath(basePath: string, query: Record<string, unknown>): string {
    if (!query || Object.keys(query).length === 0) {
      return basePath;
    }

    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) {
        continue;
      }

      if (Array.isArray(value)) {
        for (const entry of value) {
          if (entry !== undefined && entry !== null) {
            params.append(key, stringifyQueryValue(entry));
          }
        }
        continue;
      }

      params.append(key, stringifyQueryValue(value));
    }

    const serialized = params.toString();
    if (!serialized) {
      return basePath;
    }

    return `${basePath}?${serialized}`;
  }
}
