import { Injectable } from '@nestjs/common';
import type { MarketplaceHttpClient } from './marketplace-http.client.js';

@Injectable()
export class FetchMarketplaceHttpClient
  implements MarketplaceHttpClient
{
  async post(
    url: string,
    params: Record<string, string>,
  ): Promise<unknown> {
    const body = new URLSearchParams(params);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    if (!response.ok) {
      throw new Error(
        `Marketplace API request failed with HTTP ${response.status}`,
      );
    }

    return response.json();
  }
}