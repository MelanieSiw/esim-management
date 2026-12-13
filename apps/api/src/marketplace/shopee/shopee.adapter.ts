import {
  MarketplaceAdapter,
  MarketplaceSyncResult,
  UpdateMarketplacePriceInput,
} from '../marketplace.types.js';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ShopeeAdapter implements MarketplaceAdapter {
  readonly channel = 'SHOPEE_MY' as const;

  async updatePrice(
    input: UpdateMarketplacePriceInput,
  ): Promise<MarketplaceSyncResult> {
    return {
      success: true,
      externalReference: `stub-shopee-${input.channelSku}`,
    };
  }
}