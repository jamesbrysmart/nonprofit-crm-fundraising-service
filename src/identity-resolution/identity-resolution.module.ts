import { Module } from '@nestjs/common';
import { TwentyModule } from '../twenty/twenty.module';
import { PersonIdentityService } from './person-identity.service';

@Module({
  imports: [TwentyModule],
  providers: [PersonIdentityService],
  exports: [PersonIdentityService],
})
export class IdentityResolutionModule {}
