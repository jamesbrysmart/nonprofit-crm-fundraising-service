import { Module } from '@nestjs/common';
import { TwentyModule } from '../twenty/twenty.module';
import { TaskService } from './task.service';

@Module({
  imports: [TwentyModule],
  providers: [TaskService],
  exports: [TaskService],
})
export class TaskModule {}
