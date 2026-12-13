import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';

import type {
  MarketplaceAdapter,
  MarketplaceCode,
  UpdateMarketplacePriceInput,
} from './marketplace.types.js';

@Injectable()
export class MarketplaceService {
  private readonly adapters: Record<
    MarketplaceCode,
    MarketplaceAdapter
  >;

  constructor(
    private readonly shopeeAdapter: MarketplaceAdapter,
    private readonly lazadaAdapter: MarketplaceAdapter,
  ) {
    this.adapters = {
      SHOPEE_MY: this.shopeeAdapter,
      LAZADA_MY: this.lazadaAdapter,
    };
  }

  async updatePrice(
    channel: MarketplaceCode,
    input: UpdateMarketplacePriceInput,
  ) {
    const adapter = this.adapters[channel];

    if (!adapter) {
      throw new BadRequestException(
        `Unsupported marketplace: ${channel}`,
      );
    }

    return adapter.updatePrice(input);
  }
}