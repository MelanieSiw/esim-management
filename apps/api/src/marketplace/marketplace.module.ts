import { Module } from '@nestjs/common';

import { MarketplaceService } from './marketplace.service.js';
import { ShopeeAdapter } from './shopee/shopee.adapter.js';
import { LazadaAdapter } from './lazada/lazada.adapter.js';
import { LazadaApiClient } from './lazada/lazada.api-client.js';
import { FetchMarketplaceHttpClient } from './http/fetch-marketplace-http.client.js';

import {
  LAZADA_API_OPTIONS,
  LAZADA_PRICE_UPDATER,
  MARKETPLACE_HTTP_CLIENT,
} from './marketplace.tokens.js';

@Module({
  providers: [
    MarketplaceService,
    ShopeeAdapter,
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
        appKey:
          process.env['LAZADA_APP_KEY'] ?? '',
        appSecret:
          process.env['LAZADA_APP_SECRET'] ?? '',
        accessToken:
          process.env['LAZADA_ACCESS_TOKEN'] ?? '',
      }),
    },

    {
      provide: LAZADA_PRICE_UPDATER,
      useClass: LazadaApiClient,
    },
  ],

  exports: [
    MarketplaceService,
  ],
})
export class MarketplaceModule {}