import { Module, forwardRef } from '@nestjs/common';
import { GiftService } from './gift.service';
import { GiftController } from './gift.controller';
import { GiftStagingModule } from '../gift-staging/gift-staging.module';
import { ReceiptModule } from '../receipt/receipt.module';
import { IdentityResolutionModule } from '../identity-resolution/identity-resolution.module';

@Module({
  imports: [
    forwardRef(() => GiftStagingModule),
    ReceiptModule,
    IdentityResolutionModule,
  ],
  controllers: [GiftController],
  providers: [GiftService],
  exports: [GiftService],
})
export class GiftModule {}
