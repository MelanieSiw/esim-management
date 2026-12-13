import {
  Controller,
  Get,
  Param,
  Query,
} from '@nestjs/common';

import { ReportingService } from './reporting.service.js';

@Controller('reports')
export class ReportingController {
  constructor(
    private readonly reportingService: ReportingService,
  ) {}

  @Get('profit')
  async getProfitReport(
    @Query('channel') channel?: string,
  ) {
    return this.reportingService.getProfitReport(channel);
  }

  @Get('profit/:orderId')
  async getOrderProfit(
    @Param('orderId') orderId: string,
  ) {
    return this.reportingService.getOrderProfit(orderId);
  }
}