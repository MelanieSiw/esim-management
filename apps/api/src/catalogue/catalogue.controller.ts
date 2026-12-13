import { Body, Controller, Param, Patch, Post } from '@nestjs/common';
import { CatalogueService } from './catalogue.service.js';
import { UpdatePriceDto } from './dto/update-price.dto.js';

@Controller('catalogue')
export class CatalogueController {
  constructor(
    private readonly catalogueService: CatalogueService,
  ) {}

  @Post('sync')
  sync() {
    return this.catalogueService.sync();
  }

  @Patch('listings/:listingId/variations/:variationId/price')
  updatePrice(
    @Param('listingId') listingId: string,
    @Param('variationId') variationId: string,
    @Body() dto: UpdatePriceDto,
  ) {
    return this.catalogueService.updatePrice(
      listingId,
      variationId,
      dto.price,
    );
  }
}