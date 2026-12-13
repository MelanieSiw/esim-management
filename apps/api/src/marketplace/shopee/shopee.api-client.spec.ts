import { ShopeeApiClient } from './shopee.api-client.js';
import type { MarketplaceHttpClient } from '../http/marketplace-http.client.js';
import { jest } from '@jest/globals';

describe('ShopeeApiClient', () => {
  const httpClient: jest.Mocked<MarketplaceHttpClient> = {
    post: jest.fn(),
  };

  const options = {
    baseUrl: 'https://partner.shopeemobile.com',
    partnerId: '123456',
    partnerKey: 'test-partner-key',
    accessToken: 'test-access-token',
    shopId: '987654',
  };

  let client: ShopeeApiClient;

  beforeEach(() => {
    jest.clearAllMocks();
    client = new ShopeeApiClient(options, httpClient);
  });

  it('builds a Shopee price update request', () => {
    jest.spyOn(Date, 'now').mockReturnValue(1700000000000);

    const request = client.buildPriceUpdateRequest({
      itemId: '123456',
      modelId: '789012',
      price: '29.90',
    });

    expect(request.url).toBe(
      'https://partner.shopeemobile.com/api/v2/product/update_price',
    );

    expect(request.params).toMatchObject({
      partner_id: '123456',
      timestamp: '1700000000',
      access_token: 'test-access-token',
      shop_id: '987654',
      item_id: '123456',
    });

    expect(JSON.parse(request.params.price_list)).toEqual([
      {
        model_id: 789012,
        original_price: 29.9,
      },
    ]);

    expect(request.params.sign).toBeDefined();
    expect(request.params.sign).toMatch(/^[a-f0-9]{64}$/);

    jest.restoreAllMocks();
  });

  it('sends the generated request through the HTTP client', async () => {
    httpClient.post.mockResolvedValue({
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

    const result = await client.updatePrice({
      itemId: '123456',
      modelId: '789012',
      price: '29.90',
    });

    expect(httpClient.post).toHaveBeenCalledTimes(1);

    expect(httpClient.post).toHaveBeenCalledWith(
      expect.stringContaining('/api/v2/product/update_price'),
      expect.objectContaining({
        item_id: '123456',
        price_list: JSON.stringify([
          {
            model_id: 789012,
            original_price: 29.9,
          },
        ]),
      }),
    );

    expect(result.request_id).toBe('request-123');
  });
});