import { Module } from '@nestjs/common';
import { TwentyModule } from '../twenty/twenty.module';
import { GiftAidDeclarationService } from './gift-aid-declaration.service';
import { GiftAidDonorContextService } from './gift-aid-donor-context.service';
import { GiftAidPolicyService } from './gift-aid-policy.service';

@Module({
  imports: [TwentyModule],
  providers: [
    GiftAidDeclarationService,
    GiftAidDonorContextService,
    GiftAidPolicyService,
  ],
  exports: [
    GiftAidDeclarationService,
    GiftAidDonorContextService,
    GiftAidPolicyService,
  ],
})
export class GiftAidModule {}
