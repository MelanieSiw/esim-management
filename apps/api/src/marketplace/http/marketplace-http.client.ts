export interface MarketplaceHttpClient {
  post(
    url: string,
    params: Record<string, string>,
  ): Promise<unknown>;
}