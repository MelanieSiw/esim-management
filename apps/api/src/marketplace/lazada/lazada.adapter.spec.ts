import { describe, expect, it, jest } from '@jest/globals';
import { LazadaAdapter } from './lazada.adapter.js';
import type { LazadaPriceUpdater } from './lazada.api-client.js';

describe('LazadaAdapter', () => {
  it('should return success when Lazada accepts the price update', async () => {
    const apiClient: LazadaPriceUpdater = {
    updatePrice: jest
        .fn<LazadaPriceUpdater['updatePrice']>()
        .mockResolvedValue({
        code: '0',
        request_id: 'request-123',
        }),
    };

    const adapter = new LazadaAdapter(apiClient);

    const result = await adapter.updatePrice({
      listingId: 'listing-1',
      variationId: 'variation-1',
      channelSku: 'sku-123',
      price: '25.00',
      currency: 'MYR',
    });

    expect(result).toEqual({
      success: true,
      externalReference: 'request-123',
    });

    expect(apiClient.updatePrice).toHaveBeenCalledWith({
      skuId: 'sku-123',
      price: '25.00',
      quantity: 999,
    });
  });

  it('should return failure when Lazada rejects the price update', async () => {
    const apiClient: LazadaPriceUpdater = {
    updatePrice: jest
        .fn<LazadaPriceUpdater['updatePrice']>()
        .mockResolvedValue({
        code: '501',
        error_code: '501',
        error_msg: 'Update product failed',
        request_id: 'request-456',
        }),
    };

    const adapter = new LazadaAdapter(apiClient);

    const result = await adapter.updatePrice({
      listingId: 'listing-1',
      variationId: 'variation-1',
      channelSku: 'sku-123',
      price: '25.00',
      currency: 'MYR',
    });

    expect(result).toEqual({
      success: false,
      externalReference: 'request-456',
      errorMessage: 'Update product failed',
    });
  });
});