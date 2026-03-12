import { BadRequestException, Injectable } from '@nestjs/common';
import { stringifyQueryValue } from '../common/query-string.utils';
import { TwentyApiService } from '../twenty/twenty-api.service';

@Injectable()
export class TaskService {
  private readonly logContext = TaskService.name;

  constructor(private readonly twentyApiService: TwentyApiService) {}

  async listTasks(query: Record<string, unknown>): Promise<unknown> {
    const path = this.buildPath('/tasks', query ?? {});
    return this.twentyApiService.request(
      'GET',
      path,
      undefined,
      this.logContext,
    );
  }

  async getTask(id: string, query: Record<string, unknown>): Promise<unknown> {
    const normalizedId = this.normalizeId(id);
    const path = this.buildPath(`/tasks/${encodeURIComponent(normalizedId)}`, query ?? {});
    return this.twentyApiService.request(
      'GET',
      path,
      undefined,
      this.logContext,
    );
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
    return serialized.length > 0 ? `${basePath}?${serialized}` : basePath;
  }

  private normalizeId(id: string): string {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new BadRequestException('taskId is required');
    }

    return id.trim();
  }
}
