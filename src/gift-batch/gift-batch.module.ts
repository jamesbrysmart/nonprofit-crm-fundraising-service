import { Module } from '@nestjs/common';
import { GiftBatchController } from './gift-batch.controller';
import { GiftBatchService } from './gift-batch.service';
import { TwentyModule } from '../twenty/twenty.module';
import { GiftStagingModule } from '../gift-staging/gift-staging.module';
import { GiftBatchProcessingService } from './gift-batch-processing.service';
import { IdentityResolutionModule } from '../identity-resolution/identity-resolution.module';
import { GiftBatchDonorMatchService } from './gift-batch-donor-match.service';

@Module({
  imports: [TwentyModule, GiftStagingModule, IdentityResolutionModule],
  controllers: [GiftBatchController],
  providers: [
    GiftBatchService,
    GiftBatchProcessingService,
    GiftBatchDonorMatchService,
  ],
  exports: [
    GiftBatchService,
    GiftBatchProcessingService,
    GiftBatchDonorMatchService,
  ],
})
export class GiftBatchModule {}
