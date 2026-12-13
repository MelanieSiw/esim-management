import {
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { MarketplaceService } from './marketplace.service.js';
import type {
  MarketplaceAdapter,
  MarketplaceSyncResult,
} from './marketplace.types.js';

describe('MarketplaceService', () => {
  it('should route Shopee price updates to the Shopee adapter', async () => {
    const shopeeResult: MarketplaceSyncResult = {
      success: true,
      externalReference: 'stub-shopee-SHOPEE-SKU-1',
    };

    const shopeeAdapter: MarketplaceAdapter = {
      channel: 'SHOPEE_MY',

      updatePrice: jest
        .fn<MarketplaceAdapter['updatePrice']>()
        .mockResolvedValue(shopeeResult),
    };

    const lazadaAdapter: MarketplaceAdapter = {
      channel: 'LAZADA_MY',

      updatePrice: jest
        .fn<MarketplaceAdapter['updatePrice']>()
        .mockResolvedValue({
          success: true,
          externalReference: 'stub-lazada-LAZADA-SKU-1',
        }),
    };

    const service = new MarketplaceService(
      shopeeAdapter,
      lazadaAdapter,
    );

    const result = await service.updatePrice(
      'SHOPEE_MY',
      {
        listingId: 'listing-1',
        variationId: 'variation-1',
        channelSku: 'SHOPEE-SKU-1',
        price: '25.00',
        currency: 'MYR',
      },
    );

    expect(result).toEqual(shopeeResult);

    expect(shopeeAdapter.updatePrice).toHaveBeenCalledTimes(1);

    expect(shopeeAdapter.updatePrice).toHaveBeenCalledWith({
      listingId: 'listing-1',
      variationId: 'variation-1',
      channelSku: 'SHOPEE-SKU-1',
      price: '25.00',
      currency: 'MYR',
    });

    expect(lazadaAdapter.updatePrice).not.toHaveBeenCalled();
  });

  it('should route Lazada price updates to the Lazada adapter', async () => {
    const shopeeAdapter: MarketplaceAdapter = {
      channel: 'SHOPEE_MY',

      updatePrice: jest
        .fn<MarketplaceAdapter['updatePrice']>()
        .mockResolvedValue({
          success: true,
          externalReference: 'stub-shopee-SHOPEE-SKU-1',
        }),
    };

    const lazadaResult: MarketplaceSyncResult = {
      success: true,
      externalReference: 'request-123',
    };

    const lazadaAdapter: MarketplaceAdapter = {
      channel: 'LAZADA_MY',

      updatePrice: jest
        .fn<MarketplaceAdapter['updatePrice']>()
        .mockResolvedValue(lazadaResult),
    };

    const service = new MarketplaceService(
      shopeeAdapter,
      lazadaAdapter,
    );

    const result = await service.updatePrice(
      'LAZADA_MY',
      {
        listingId: 'listing-1',
        variationId: 'variation-1',
        channelSku: 'LAZADA-SKU-1',
        price: '25.00',
        currency: 'MYR',
      },
    );

    expect(result).toEqual(lazadaResult);

    expect(lazadaAdapter.updatePrice).toHaveBeenCalledTimes(1);

    expect(lazadaAdapter.updatePrice).toHaveBeenCalledWith({
      listingId: 'listing-1',
      variationId: 'variation-1',
      channelSku: 'LAZADA-SKU-1',
      price: '25.00',
      currency: 'MYR',
    });

    expect(shopeeAdapter.updatePrice).not.toHaveBeenCalled();
  });
});