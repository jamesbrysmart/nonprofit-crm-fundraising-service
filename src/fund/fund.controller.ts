import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { FundService } from './fund.service';

@Controller('funds')
export class FundController {
  constructor(private readonly fundService: FundService) {}

  @Get()
  async listFunds(@Query() query: Record<string, unknown>): Promise<unknown> {
    return this.fundService.listFunds(query ?? {});
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async createFund(@Body() body: unknown): Promise<unknown> {
    return this.fundService.createFund(body ?? {});
  }

  @Get(':id')
  async getFund(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
  ): Promise<unknown> {
    return this.fundService.getFund(id, query ?? {});
  }

  @Patch(':id')
  async updateFund(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    return this.fundService.updateFund(id, body ?? {});
  }
}
