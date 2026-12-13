import { Module } from '@nestjs/common';
import { OrdersModule } from './orders/orders.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProviderModule } from './provider/provider.module.js';
import { CatalogueModule } from './catalogue/catalogue.module.js';
import { MarketplaceModule } from './marketplace/marketplace.module.js';
import { ReportingModule } from './reporting/reporting.module.js';
import { SettingsModule } from './settings/settings.module.js';

@Module({
  imports: [PrismaModule, OrdersModule, ProviderModule, CatalogueModule, MarketplaceModule, ReportingModule, SettingsModule],
})
export class AppModule {}
