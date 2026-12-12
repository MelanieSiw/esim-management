export type ChannelRule = {
  code: 'WEBSITE' | 'SHOPEE_MY' | 'LAZADA_MY';
  name: string;
  maxSkuCount?: number;
  maxVariationTiers?: number;
  maxPriceRatio?: number;
};

export const CHANNEL_RULES: Record<
  ChannelRule['code'],
  ChannelRule
> = {
  WEBSITE: {
    code: 'WEBSITE',
    name: 'Website',
  },

  SHOPEE_MY: {
    code: 'SHOPEE_MY',
    name: 'Shopee Malaysia',
    maxSkuCount: 50,
    maxVariationTiers: 2,
    maxPriceRatio: 7,
  },

  LAZADA_MY: {
    code: 'LAZADA_MY',
    name: 'Lazada Malaysia',
    maxSkuCount: 60,
    maxVariationTiers: 2,
  },
};