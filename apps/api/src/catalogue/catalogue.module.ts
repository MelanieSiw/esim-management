import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module.js';
import { MarketplaceModule } from '../marketplace/marketplace.module.js';
import { CatalogueController } from './catalogue.controller.js';
import { CatalogueService } from './catalogue.service.js';
import { SettingsModule } from '../settings/settings.module.js';

@Module({
  imports: [PrismaModule, MarketplaceModule, SettingsModule],
  controllers: [CatalogueController],
  providers: [CatalogueService],
  exports: [CatalogueService],
})
export class CatalogueModule {}