import { describe, expect, it, jest } from '@jest/globals';
import { LazadaApiClient } from './lazada.api-client.js';
import { MarketplaceHttpClient } from '../http/marketplace-http.client.js';

describe('LazadaApiClient', () => {
  it('should build a signed price update request', () => {
    const httpClient: MarketplaceHttpClient = {
    post: jest
        .fn<MarketplaceHttpClient['post']>()
        .mockResolvedValue({
        success: true,
        }),
    };

    const client = new LazadaApiClient(
    {
        baseUrl: 'https://api.lazada.com.my/rest',
        appKey: 'test-app-key',
        appSecret: 'test-app-secret',
        accessToken: 'test-access-token',
    },
    httpClient,
    );

    const request = client.buildPriceUpdateRequest({
      skuId: '123456789',
      price: '25.00',
      quantity: 999,
    });

    expect(request.url).toBe(
      'https://api.lazada.com.my/rest/product/price_quantity/update',
    );

    expect(request.params.app_key).toBe(
      'test-app-key',
    );

    expect(request.params.access_token).toBe(
      'test-access-token',
    );

    expect(request.params.sign_method).toBe(
      'sha256',
    );

    expect(request.params.sign).toMatch(/^[A-F0-9]+$/);

    expect(request.params.payload).toContain(
      '"SkuId":"123456789"',
    );

    expect(request.params.payload).toContain(
      '"price":"25.00"',
    );
  });

  it('should send the signed request through the HTTP client', async () => {
    const httpClient: MarketplaceHttpClient = {
    post: jest
        .fn<MarketplaceHttpClient['post']>()
        .mockResolvedValue({
        success: true,
        }),
    };

    const client = new LazadaApiClient(
        {
        baseUrl: 'https://api.lazada.com.my/rest',
        appKey: 'test-app-key',
        appSecret: 'test-app-secret',
        accessToken: 'test-access-token',
        },
        httpClient,
    );

    const result = await client.updatePrice({
        skuId: '123456789',
        price: '25.00',
        quantity: 999,
    });

    expect(result).toEqual({
        success: true,
    });

    expect(httpClient.post).toHaveBeenCalledTimes(1);
    expect(httpClient.post).toHaveBeenCalledWith(
        'https://api.lazada.com.my/rest/product/price_quantity/update',
        expect.objectContaining({
        app_key: 'test-app-key',
        access_token: 'test-access-token',
        sign_method: 'sha256',
        sign: expect.any(String),
        payload: expect.stringContaining('"SkuId":"123456789"'),
        }),
    );
    });
});