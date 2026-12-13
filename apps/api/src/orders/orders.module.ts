import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ProviderModule } from '../provider/provider.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { ReportingModule } from '../reporting/reporting.module.js';

@Module({
  imports: [PrismaModule, ProviderModule, ReportingModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}