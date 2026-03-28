import { Controller, Get, Param, Post } from '@nestjs/common';
import { GiftAidClaimBatchService } from './gift-aid-claim-batch.service';

@Controller('gift-aid-claim-batches')
export class GiftAidClaimBatchController {
  constructor(
    private readonly giftAidClaimBatchService: GiftAidClaimBatchService,
  ) {}

  @Get('current-draft')
  async getCurrentDraft(): Promise<unknown> {
    const batch = await this.giftAidClaimBatchService.getCurrentDraftBatch();
    return {
      data: {
        giftAidClaimBatch: batch ?? null,
      },
    };
  }

  @Post(':id/submit')
  async submitBatch(@Param('id') id: string): Promise<unknown> {
    const result = await this.giftAidClaimBatchService.submitBatch(id);
    return {
      data: {
        submittedBatch: result.submittedBatch,
        nextDraftBatch: result.nextDraftBatch,
      },
    };
  }
}
