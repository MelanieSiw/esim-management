import { Module } from '@nestjs/common';
import { ProviderModule } from '../provider/provider.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [ProviderModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
