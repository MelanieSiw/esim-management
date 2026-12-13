import { Module } from '@nestjs/common';

import { MarketplaceService } from './marketplace.service.js';
import { ShopeeAdapter } from './shopee/shopee.adapter.js';
import { ShopeeApiClient } from './shopee/shopee.api-client.js';
import { LazadaAdapter } from './lazada/lazada.adapter.js';
import { LazadaApiClient } from './lazada/lazada.api-client.js';
import { FetchMarketplaceHttpClient } from './http/fetch-marketplace-http.client.js';

import {
    LAZADA_ADAPTER,
  LAZADA_API_OPTIONS,
  LAZADA_PRICE_UPDATER,
  MARKETPLACE_HTTP_CLIENT,
  SHOPEE_ADAPTER,
  SHOPEE_API_OPTIONS,
  SHOPEE_PRICE_UPDATER,
} from './marketplace.tokens.js';

@Module({
  providers: [
    MarketplaceService,
    ShopeeAdapter,
    {
    provide: SHOPEE_ADAPTER,
    useExisting: ShopeeAdapter,
    },

    LazadaAdapter,
    {
    provide: LAZADA_ADAPTER,
    useExisting: LazadaAdapter,
    },

    {
      provide: SHOPEE_API_OPTIONS,
      useFactory: () => ({
        baseUrl:
          process.env['SHOPEE_API_BASE_URL'] ??
          'https://partner.shopeemobile.com',
        partnerId: process.env['SHOPEE_PARTNER_ID'] ?? '',
        partnerKey: process.env['SHOPEE_PARTNER_KEY'] ?? '',
        accessToken: process.env['SHOPEE_ACCESS_TOKEN'] ?? '',
        shopId: process.env['SHOPEE_SHOP_ID'] ?? '',
      }),
    },

    {
      provide: SHOPEE_PRICE_UPDATER,
      useClass: ShopeeApiClient,
    },

    LazadaAdapter,

    {
      provide: MARKETPLACE_HTTP_CLIENT,
      useClass: FetchMarketplaceHttpClient,
    },

    {
      provide: LAZADA_API_OPTIONS,
      useFactory: () => ({
        baseUrl:
          process.env['LAZADA_API_BASE_URL'] ??
          'https://api.lazada.com.my/rest',
        appKey: process.env['LAZADA_APP_KEY'] ?? '',
        appSecret: process.env['LAZADA_APP_SECRET'] ?? '',
        accessToken: process.env['LAZADA_ACCESS_TOKEN'] ?? '',
      }),
    },

    {
      provide: LAZADA_PRICE_UPDATER,
      useClass: LazadaApiClient,
    },
  ],

  exports: [
    MarketplaceService,
    SHOPEE_ADAPTER,
    LAZADA_ADAPTER,
  ],
})
export class MarketplaceModule {}