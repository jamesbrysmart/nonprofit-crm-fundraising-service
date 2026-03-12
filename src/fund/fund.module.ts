import { Module } from '@nestjs/common';
import { TwentyModule } from '../twenty/twenty.module';
import { FundController } from './fund.controller';
import { FundService } from './fund.service';

@Module({
  imports: [TwentyModule],
  controllers: [FundController],
  providers: [FundService],
  exports: [FundService],
})
export class FundModule {}
