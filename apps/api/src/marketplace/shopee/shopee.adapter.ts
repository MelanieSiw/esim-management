import { Inject, Injectable } from '@nestjs/common';
import type {
  MarketplaceAdapter,
  MarketplaceSyncResult,
  UpdateMarketplacePriceInput,
} from '../marketplace.types.js';
import {
  SHOPEE_PRICE_UPDATER,
} from '../marketplace.tokens.js';
import type {
  ShopeePriceUpdater,
} from './shopee.api-client.js';

@Injectable()
export class ShopeeAdapter implements MarketplaceAdapter {
  readonly channel = 'SHOPEE_MY' as const;

  constructor(
    @Inject(SHOPEE_PRICE_UPDATER)
    private readonly apiClient: ShopeePriceUpdater,
  ) {}

  async updatePrice(
    input: UpdateMarketplacePriceInput,
    ): Promise<MarketplaceSyncResult> {
    if (!input.channelListingId) {
        return {
        success: false,
        errorMessage: 'Shopee item ID is missing.',
        };
    }

    if (!input.channelVariationId) {
        return {
        success: false,
        errorMessage: 'Shopee model ID is missing.',
        };
    }

    const result = await this.apiClient.updatePrice({
        itemId: input.channelListingId,
        modelId: input.channelVariationId,
        price: input.price,
    });

    const failureList = result.response?.failure_list ?? [];

    const success = !result.error && failureList.length === 0;

    if (!success) {
        return {
        success: false,
        externalReference: result.request_id,
        errorMessage:
            result.message ??
            result.error ??
            failureList[0]?.failed_reason ??
            'Shopee price update failed.',
        };
    }

    return {
        success: true,
        externalReference:
        result.request_id ?? input.channelVariationId,
    };
 }
}