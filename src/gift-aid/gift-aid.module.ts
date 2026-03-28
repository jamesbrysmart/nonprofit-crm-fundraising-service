import { Module } from '@nestjs/common';
import { TwentyModule } from '../twenty/twenty.module';
import { GiftAidClaimBatchController } from './gift-aid-claim-batch.controller';
import { GiftAidClaimBatchService } from './gift-aid-claim-batch.service';
import { GiftAidDeclarationService } from './gift-aid-declaration.service';
import { GiftAidDonorContextService } from './gift-aid-donor-context.service';
import { GiftAidPolicyService } from './gift-aid-policy.service';

@Module({
  imports: [TwentyModule],
  controllers: [GiftAidClaimBatchController],
  providers: [
    GiftAidClaimBatchService,
    GiftAidDeclarationService,
    GiftAidDonorContextService,
    GiftAidPolicyService,
  ],
  exports: [
    GiftAidClaimBatchService,
    GiftAidDeclarationService,
    GiftAidDonorContextService,
    GiftAidPolicyService,
  ],
})
export class GiftAidModule {}
