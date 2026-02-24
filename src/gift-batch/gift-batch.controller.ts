import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { GiftBatchService } from './gift-batch.service';
import {
  GiftBatchProcessingService,
  GiftBatchRunSnapshot,
  StartGiftBatchRunInput,
} from './gift-batch-processing.service';
import {
  CreateDonorsRunSnapshot,
  DonorMatchRunSnapshot,
  GiftBatchDonorMatchService,
  StartCreateDonorsRunInput,
  StartDonorMatchRunInput,
} from './gift-batch-donor-match.service';

@Controller('gift-batches')
export class GiftBatchController {
  constructor(
    private readonly giftBatchService: GiftBatchService,
    private readonly giftBatchProcessingService: GiftBatchProcessingService,
    private readonly giftBatchDonorMatchService: GiftBatchDonorMatchService,
  ) {}

  @Get()
  list(@Query() query: Record<string, unknown>): Promise<unknown> {
    return this.giftBatchService.listGiftBatches(query ?? {});
  }

  @Post()
  create(@Body() payload: unknown): Promise<unknown> {
    return this.giftBatchService.createGiftBatch(payload ?? {});
  }

  @Post(':id/process')
  startProcessRun(
    @Param('id') batchId: string,
    @Body() payload: StartGiftBatchRunInput,
  ): Promise<GiftBatchRunSnapshot> {
    return this.giftBatchProcessingService.startRun(batchId, payload ?? {});
  }

  @Get(':id/process/:runId')
  getProcessRun(
    @Param('id') batchId: string,
    @Param('runId') runId: string,
  ): GiftBatchRunSnapshot {
    return this.giftBatchProcessingService.getRun(batchId, runId);
  }

  @Post(':id/donor-match')
  startDonorMatchRun(
    @Param('id') batchId: string,
    @Body() payload: StartDonorMatchRunInput,
  ): Promise<DonorMatchRunSnapshot> {
    return this.giftBatchDonorMatchService.startRun(batchId, payload ?? {});
  }

  @Get(':id/donor-match/:runId')
  getDonorMatchRun(
    @Param('id') batchId: string,
    @Param('runId') runId: string,
  ): DonorMatchRunSnapshot {
    return this.giftBatchDonorMatchService.getRun(batchId, runId);
  }

  @Post(':id/donor-match/create-donors/run')
  startCreateDonorsRun(
    @Param('id') batchId: string,
    @Body() payload: StartCreateDonorsRunInput,
  ): Promise<CreateDonorsRunSnapshot> {
    return this.giftBatchDonorMatchService.startCreateDonorsRun(
      batchId,
      payload ?? {},
    );
  }

  @Get(':id/donor-match/create-donors/run/:runId')
  getCreateDonorsRun(
    @Param('id') batchId: string,
    @Param('runId') runId: string,
  ): CreateDonorsRunSnapshot {
    return this.giftBatchDonorMatchService.getCreateDonorsRun(batchId, runId);
  }

  @Get(':id')
  getById(
    @Param('id') batchId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<unknown> {
    return this.giftBatchService.getGiftBatch(batchId, query ?? {});
  }

  @Patch(':id')
  update(
    @Param('id') batchId: string,
    @Body() payload: unknown,
  ): Promise<unknown> {
    return this.giftBatchService.updateGiftBatch(batchId, payload ?? {});
  }
}
