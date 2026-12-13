import { Module } from '@nestjs/common';
import { OrdersModule } from './orders/orders.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProviderModule } from './provider/provider.module.js';
import { CatalogueModule } from './catalogue/catalogue.module.js';

@Module({
  imports: [PrismaModule, OrdersModule, ProviderModule, CatalogueModule],
})
export class AppModule {}
