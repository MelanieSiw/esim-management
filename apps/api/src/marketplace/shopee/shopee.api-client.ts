import { createHmac } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { MarketplaceHttpClient } from '../http/marketplace-http.client.js';
import {
  MARKETPLACE_HTTP_CLIENT,
  SHOPEE_API_OPTIONS,
} from '../marketplace.tokens.js';

type ShopeeApiClientOptions = {
  baseUrl: string;
  partnerId: string;
  partnerKey: string;
  accessToken: string;
  shopId: string;
};

export type ShopeePriceUpdateInput = {
  itemId: string;
  modelId: string;
  price: string;
};

export type ShopeePriceUpdateResponse = {
  error?: string;
  message?: string;
  request_id?: string;
  response?: {
    success_list?: Array<{
      model_id: number;
      original_price: number;
    }>;
    failure_list?: Array<{
      model_id: number;
      failed_reason?: string;
    }>;
  };
};

type ShopeeRequest = {
  url: string;
  params: Record<string, string>;
};

export interface ShopeePriceUpdater {
  updatePrice(
    input: ShopeePriceUpdateInput,
  ): Promise<ShopeePriceUpdateResponse>;
}

@Injectable()
export class ShopeeApiClient implements ShopeePriceUpdater {
  constructor(
    @Inject(SHOPEE_API_OPTIONS)
    private readonly options: ShopeeApiClientOptions,

    @Inject(MARKETPLACE_HTTP_CLIENT)
    private readonly httpClient: MarketplaceHttpClient,
  ) {}

  buildPriceUpdateRequest(
    input: ShopeePriceUpdateInput,
  ): ShopeeRequest {
    const path = '/api/v2/product/update_price';
    const timestamp = Math.floor(Date.now() / 1000).toString();

    const signBaseString =
      `${this.options.partnerId}` +
      `${path}` +
      `${timestamp}` +
      `${this.options.accessToken}` +
      `${this.options.shopId}`;

    const sign = createHmac(
      'sha256',
      this.options.partnerKey,
    )
      .update(signBaseString)
      .digest('hex');

    const priceList = JSON.stringify([
      {
        model_id: Number(input.modelId),
        original_price: Number(input.price),
      },
    ]);

    return {
      url: `${this.options.baseUrl}${path}`,
      params: {
        partner_id: this.options.partnerId,
        timestamp,
        access_token: this.options.accessToken,
        shop_id: this.options.shopId,
        sign,
        item_id: input.itemId,
        price_list: priceList,
      },
    };
  }

  async updatePrice(
    input: ShopeePriceUpdateInput,
  ): Promise<ShopeePriceUpdateResponse> {
    const request = this.buildPriceUpdateRequest(input);

    return this.httpClient.post(
      request.url,
      request.params,
    ) as Promise<ShopeePriceUpdateResponse>;
  }
}