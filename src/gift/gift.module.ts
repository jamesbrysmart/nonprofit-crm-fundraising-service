import { Module, forwardRef } from '@nestjs/common';
import { GiftService } from './gift.service';
import { GiftController } from './gift.controller';
import { GiftStagingModule } from '../gift-staging/gift-staging.module';
import { ReceiptModule } from '../receipt/receipt.module';
import { IdentityResolutionModule } from '../identity-resolution/identity-resolution.module';
import { GiftAidModule } from '../gift-aid/gift-aid.module';

@Module({
  imports: [
    forwardRef(() => GiftStagingModule),
    ReceiptModule,
    GiftAidModule,
    IdentityResolutionModule,
  ],
  controllers: [GiftController],
  providers: [GiftService],
  exports: [GiftService],
})
export class GiftModule {}
