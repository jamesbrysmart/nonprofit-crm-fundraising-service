import { Module } from '@nestjs/common';
import { AppealModule } from '../appeal/appeal.module';
import { GiftBatchModule } from '../gift-batch/gift-batch.module';
import { GiftStagingModule } from '../gift-staging/gift-staging.module';
import { OpportunityModule } from '../opportunity/opportunity.module';
import { RecurringAgreementModule } from '../recurring-agreement/recurring-agreement.module';
import { TaskModule } from '../task/task.module';
import { AssistantChatService } from './assistant-chat.service';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [
    AppealModule,
    GiftBatchModule,
    GiftStagingModule,
    OpportunityModule,
    RecurringAgreementModule,
    TaskModule,
  ],
  controllers: [AssistantController],
  providers: [AssistantService, AssistantChatService],
  exports: [AssistantService, AssistantChatService],
})
export class AssistantModule {}
