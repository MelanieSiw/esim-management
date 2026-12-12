export type PricingConfig = {
  markupMultiplier: number;
  usdToMyr: number;
};

export const DEFAULT_PRICING: PricingConfig = {
  markupMultiplier: 1.5,
  usdToMyr: 4.0,
};

export function calculateSellingPrice(
  netPrice: number,
  config: PricingConfig = DEFAULT_PRICING,
): number {
  const price =
    netPrice *
    config.markupMultiplier *
    config.usdToMyr;

  return Math.round(price * 100) / 100;
}

export function calculatePriceRatio(
  prices: number[],
): number {
  if (prices.length === 0) {
    return 0;
  }

  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);

  if (lowest <= 0) {
    throw new Error(
      'Cannot calculate price ratio with a price <= 0',
    );
  }

  return highest / lowest;
}