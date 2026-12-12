import {
  Body,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { ProviderService } from './provider.service.js';

@Controller('provider')
export class ProviderController {
  constructor(
    private readonly providerService: ProviderService,
  ) {}

  @Post('webhook')
  @HttpCode(200)
  async webhook(@Body() payload: Record<string, unknown>) {
    await this.providerService.handleWebhook(payload);

    return {
      code: '0000',
      msg: 'success',
    };
  }
}