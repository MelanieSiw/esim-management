import { Controller, Post } from '@nestjs/common';
import { CatalogueService } from './catalogue.service.js';

@Controller('catalogue')
export class CatalogueController {
  constructor(private readonly catalogueService: CatalogueService) {}

  @Post('sync')
  sync() {
    return this.catalogueService.sync();
  }
}