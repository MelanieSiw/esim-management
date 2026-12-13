export type MarketplaceCode = 'SHOPEE_MY' | 'LAZADA_MY';

export type UpdateMarketplacePriceInput = {
  listingId: string;
  variationId: string;
  channelSku: string;
  price: string;
  currency: 'MYR';
};

export type MarketplaceSyncResult = {
  success: boolean;
  externalReference?: string;
  errorMessage?: string;
};

export interface MarketplaceAdapter {
  readonly channel: MarketplaceCode;

  updatePrice(
    input: UpdateMarketplacePriceInput,
  ): Promise<MarketplaceSyncResult>;
}