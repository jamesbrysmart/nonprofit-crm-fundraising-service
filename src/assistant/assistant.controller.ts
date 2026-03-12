import { Body, Controller, Get, Post } from '@nestjs/common';
import { AssistantChatService } from './assistant-chat.service';
import { AssistantService } from './assistant.service';
import {
  AssistantChatRequest,
  AssistantChatResponse,
  DailyPrioritiesResponse,
} from './assistant.types';

@Controller('assistant')
export class AssistantController {
  constructor(
    private readonly assistantService: AssistantService,
    private readonly assistantChatService: AssistantChatService,
  ) {}

  @Get('daily-priorities')
  getDailyPriorities(): Promise<DailyPrioritiesResponse> {
    return this.assistantService.getDailyPriorities();
  }

  @Post('chat')
  chat(@Body() body: AssistantChatRequest): Promise<AssistantChatResponse> {
    return this.assistantChatService.chat(body);
  }
}
