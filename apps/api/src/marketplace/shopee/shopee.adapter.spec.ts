import { ShopeeAdapter } from './shopee.adapter.js';
import type { ShopeePriceUpdater } from './shopee.api-client.js';
import { jest } from '@jest/globals';

describe('ShopeeAdapter', () => {
  const apiClient: jest.Mocked<ShopeePriceUpdater> = {
    updatePrice: jest.fn(),
  };

  let adapter: ShopeeAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new ShopeeAdapter(apiClient);
  });

  const input = {
    listingId: 'internal-listing-id',
    variationId: 'internal-variation-id',
    channelSku: 'SELLER-SKU-001',
    channelListingId: '123456',
    channelVariationId: '789012',
    price: '29.90',
    currency: 'MYR' as const,
  };

  it('updates the Shopee price using external item and model IDs', async () => {
    apiClient.updatePrice.mockResolvedValue({
      request_id: 'request-123',
      response: {
        success_list: [
          {
            model_id: 789012,
            original_price: 29.9,
          },
        ],
        failure_list: [],
      },
    });

    const result = await adapter.updatePrice(input);

    expect(apiClient.updatePrice).toHaveBeenCalledWith({
      itemId: '123456',
      modelId: '789012',
      price: '29.90',
    });

    expect(result).toEqual({
      success: true,
      externalReference: 'request-123',
    });
  });

  it('fails when the Shopee item ID is missing', async () => {
    const result = await adapter.updatePrice({
      ...input,
      channelListingId: undefined,
    });

    expect(apiClient.updatePrice).not.toHaveBeenCalled();

    expect(result).toEqual({
      success: false,
      errorMessage: 'Shopee item ID is missing.',
    });
  });

  it('fails when the Shopee model ID is missing', async () => {
    const result = await adapter.updatePrice({
      ...input,
      channelVariationId: undefined,
    });

    expect(apiClient.updatePrice).not.toHaveBeenCalled();

    expect(result).toEqual({
      success: false,
      errorMessage: 'Shopee model ID is missing.',
    });
  });

  it('returns a failure when Shopee reports a failed model', async () => {
    apiClient.updatePrice.mockResolvedValue({
      request_id: 'request-456',
      response: {
        success_list: [],
        failure_list: [
          {
            model_id: 789012,
            failed_reason: 'Invalid price',
          },
        ],
      },
    });

    const result = await adapter.updatePrice(input);

    expect(result).toEqual({
      success: false,
      externalReference: 'request-456',
      errorMessage: 'Invalid price',
    });
  });
});