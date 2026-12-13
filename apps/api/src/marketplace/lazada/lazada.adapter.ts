import type {
  MarketplaceAdapter,
  MarketplaceSyncResult,
  UpdateMarketplacePriceInput,
} from '../marketplace.types.js';
import type { LazadaPriceUpdater } from './lazada.api-client.js';
import { LAZADA_PRICE_UPDATER } from '../marketplace.tokens.js';
import { Inject, Injectable } from '@nestjs/common';

@Injectable()
export class LazadaAdapter implements MarketplaceAdapter {
  readonly channel = 'LAZADA_MY' as const;

  constructor(
    @Inject(LAZADA_PRICE_UPDATER)
    private readonly apiClient: LazadaPriceUpdater,
  ) {}

  async updatePrice(
    input: UpdateMarketplacePriceInput,
  ): Promise<MarketplaceSyncResult> {
    const result = await this.apiClient.updatePrice({
    skuId: input.channelSku,
    price: input.price,
    quantity: 999,
    });

    const success =
    result.success === true ||
    result.success === 'true' ||
    result.code === '0';

    if (!success) {
    return {
        success: false,
        externalReference: result.request_id,
        errorMessage:
        result.error_msg ??
        result.error_code ??
        'Lazada price update failed.',
    };
    }

    return {
    success: true,
    externalReference:
        result.request_id ?? input.channelSku,
    };
  }
}