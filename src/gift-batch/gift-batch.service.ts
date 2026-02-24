import { BadRequestException, Injectable } from '@nestjs/common';
import { TwentyApiService } from '../twenty/twenty-api.service';

@Injectable()
export class GiftBatchService {
  private readonly logContext = GiftBatchService.name;

  constructor(private readonly twentyApiService: TwentyApiService) {}

  async listGiftBatches(query: Record<string, unknown>): Promise<unknown> {
    const path = this.buildPath('/giftBatches', query);
    return this.twentyApiService.request(
      'GET',
      path,
      undefined,
      this.logContext,
    );
  }

  async createGiftBatch(payload: unknown): Promise<unknown> {
    return this.twentyApiService.request(
      'POST',
      '/giftBatches',
      payload,
      this.logContext,
    );
  }

  async getGiftBatch(
    batchId: string,
    query: Record<string, unknown>,
  ): Promise<unknown> {
    const trimmedId = this.ensureId(batchId);
    const basePath = `/giftBatches/${encodeURIComponent(trimmedId)}`;
    const path = this.buildPath(basePath, query);
    return this.twentyApiService.request(
      'GET',
      path,
      undefined,
      this.logContext,
    );
  }

  async updateGiftBatch(batchId: string, payload: unknown): Promise<unknown> {
    const trimmedId = this.ensureId(batchId);
    return this.twentyApiService.request(
      'PATCH',
      `/giftBatches/${encodeURIComponent(trimmedId)}`,
      payload,
      this.logContext,
    );
  }

  private buildPath(basePath: string, query: Record<string, unknown>): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === undefined || value === null) {
        continue;
      }
      if (Array.isArray(value)) {
        value.forEach((entry) => {
          if (entry !== undefined && entry !== null) {
            params.append(key, this.stringifyQueryValue(entry));
          }
        });
        continue;
      }
      params.append(key, this.stringifyQueryValue(value));
    }
    const queryString = params.toString();
    return queryString ? `${basePath}?${queryString}` : basePath;
  }

  private stringifyQueryValue(value: unknown): string {
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      return String(value);
    }
    if (value === undefined || value === null) {
      return '';
    }
    return JSON.stringify(value);
  }

  private ensureId(id: string): string {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new BadRequestException('giftBatchId is required');
    }
    return id.trim();
  }
}
