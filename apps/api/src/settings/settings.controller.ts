import {
  Body,
  Controller,
  Get,
  Put,
} from '@nestjs/common';

import { SettingsService } from './settings.service.js';

@Controller('settings')
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
  ) {}

  @Get('pricing')
  getPricing() {
    return this.settingsService.getPricing();
  }

  @Put('pricing')
  updatePricing(
    @Body()
    body: {
      markup: number;
      usdToMyr: number;
    },
  ) {
    return this.settingsService.updatePricing(body);
  }
}