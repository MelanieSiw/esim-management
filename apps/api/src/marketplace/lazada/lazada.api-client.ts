import { createHmac } from 'node:crypto';
import type { MarketplaceHttpClient } from '../http/marketplace-http.client.js';
import { LAZADA_API_OPTIONS, MARKETPLACE_HTTP_CLIENT } from '../marketplace.tokens.js';
import { Inject, Injectable } from '@nestjs/common/decorators/core/index.js';

type LazadaApiClientOptions = {
  baseUrl: string;
  appKey: string;
  appSecret: string;
  accessToken: string;
};

export type LazadaPriceUpdateInput = {
  skuId: string;
  price: string;
  quantity: number;
};

export type LazadaPriceUpdateResponse = {
  code?: string;
  success?: string | boolean;
  request_id?: string;
  error_code?: string;
  error_msg?: string;
  data?: unknown;
};

type LazadaRequestParams = {
  app_key: string;
  access_token: string;
  payload: string;
  sign_method: string;
  timestamp: string;
  sign: string;
};

type LazadaRequest = {
  url: string;
  params: LazadaRequestParams;
};

export interface LazadaPriceUpdater {
  updatePrice(
    input: LazadaPriceUpdateInput,
  ): Promise<LazadaPriceUpdateResponse>;
}

@Injectable()
export class LazadaApiClient implements LazadaPriceUpdater {
  constructor(
    @Inject(LAZADA_API_OPTIONS)
    private readonly options: LazadaApiClientOptions,

    @Inject(MARKETPLACE_HTTP_CLIENT)
    private readonly httpClient: MarketplaceHttpClient,
  ) {}

  buildPriceUpdateRequest(
    input: LazadaPriceUpdateInput,
  ): LazadaRequest {
    const path = '/product/price_quantity/update';

    const timestamp = Date.now().toString();

    const payload = JSON.stringify({
      Request: {
        Product: {
          Skus: {
            Sku: [
              {
                SkuId: input.skuId,
                price: input.price,
                quantity: input.quantity.toString(),
              },
            ],
          },
        },
      },
    });

    const paramsWithoutSign = {
      app_key: this.options.appKey,
      access_token: this.options.accessToken,
      payload,
      sign_method: 'sha256',
      timestamp,
    };

    const sign = this.generateSignature(
      path,
      paramsWithoutSign,
    );

    const params: LazadaRequestParams = {
      ...paramsWithoutSign,
      sign,
    };

    return {
      url: `${this.options.baseUrl}${path}`,
      params,
    };
  }

  private generateSignature(
    path: string,
    params: Omit<LazadaRequestParams, 'sign'>,
  ): string {
    const sortedKeys = Object.keys(params).sort();

    const concatenated = sortedKeys
      .map((key) => `${key}${params[key as keyof typeof params]}`)
      .join('');

    const signString = `${path}${concatenated}`;

    return createHmac(
      'sha256',
      this.options.appSecret,
    )
      .update(signString)
      .digest('hex')
      .toUpperCase();
  }

  async updatePrice(
    input: LazadaPriceUpdateInput,
    ): Promise<LazadaPriceUpdateResponse> {
    const request = this.buildPriceUpdateRequest(input);

    return this.httpClient.post(
        request.url,
        request.params,
    ) as Promise<LazadaPriceUpdateResponse>;
}
}