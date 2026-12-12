/**
 * Listing grouping engine.
 *
 * Every listing is a FULL grid: Tier 1 (data) x Tier 2 (days), and every
 * cell of the grid is exactly one provider product.
 *
 * Marketplaces (Shopee / Lazada):
 *   1. Group products by country + product type (assignment requirement).
 *   2. Treat each group as a grid: rows = data tiers, columns = day counts.
 *   3. Cut the rows into contiguous "bands" (DP, fewest listings wins).
 *      Inside a band, cut the day columns greedily from the left, extending
 *      each listing while it still satisfies the SKU and price-ratio limits.
 *      Greedy is optimal here because the rules are monotone: if a rectangle
 *      is valid, every smaller rectangle inside it is valid too.
 *   4. Nothing is ever dropped: a single cell always satisfies the limits.
 *
 * Website: no limits, so one listing per country + product type.
 */

export type ProductType = 'DAILY_PACK' | 'DATA_PACK';

export type Channel = 'WEBSITE' | 'SHOPEE' | 'LAZADA';

export type ProviderProduct = {
  productCode: string;
  productName: string;
  productType: ProductType;

  countryCodeList: string[];

  netPrice: number | string;

  usagePeriod?: number | null;
  validityPeriod?: number | null;

  dataLimited: string;

  dataTotal?: number | string | null;
  dataUnit?: string | null;

  highSpeed?: string | null;

  activeType: string;
};

export type ListingVariation = {
  productCode: string;
  dataLabel: string;
  days: number;
  price: number;
};

export type GeneratedListing = {
  channel: Channel;

  countryKey: string;
  countryLabel: string;

  productType: ProductType;

  title: string;

  tier1Name: string;
  tier2Name: string;

  variations: ListingVariation[];

  minPrice: number;
  maxPrice: number;
  priceRatio: number;
};

export type BuildOptions = {
  /** selling price = cost x multiplier x usdToMyr (default 1.5) */
  multiplier?: number;
  /** default 4.00 */
  usdToMyr?: number;
  /**
   * Shave this much off the platform's price-ratio limit so that later admin
   * price overrides have headroom (e.g. 0.5 turns Shopee's 7x into 6.5x).
   */
  ratioSafetyMargin?: number;
  /**
   * Keep "Unlimited" and the 100GB/day tier out of the capped 1-3GB listings
   * (they are a different kind of product and price band). Default: true for
   * Shopee, false for Lazada/website, where limits do not force a split.
   */
  separateTopTier?: boolean;
};

type ListingRules = {
  maxSkus: number;
  maxPriceRatio?: number;
  maxVariationTiers: number;
};

const DEFAULT_MULTIPLIER = 1.5;
const DEFAULT_USD_TO_MYR = 4.0;

export const CHANNEL_RULES: Record<Channel, ListingRules> = {
  WEBSITE: {
    maxSkus: Number.MAX_SAFE_INTEGER,
    maxVariationTiers: 2,
  },
  LAZADA: {
    maxSkus: 60,
    maxVariationTiers: 2,
  },
  SHOPEE: {
    maxSkus: 50,
    maxPriceRatio: 7,
    maxVariationTiers: 2,
  },
};

const COUNTRY_LABELS: Record<string, string> = {
  CN: 'China',
  TH: 'Thailand',
  SG: 'Singapore',
  VN: 'Vietnam',
  'HK+MO': 'Hong Kong & Macau',
};

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function getCountryKey(product: ProviderProduct): string {
  return [...product.countryCodeList].sort().join('+');
}

function getCountryLabel(countryKey: string): string {
  return COUNTRY_LABELS[countryKey] ?? countryKey;
}

/** Prices are rounded to 2 dp: the platform sees the rounded number. */
function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function getPrice(
  product: ProviderProduct,
  multiplier: number,
  usdToMyr: number,
): number {
  return round2(Number(product.netPrice) * multiplier * usdToMyr);
}

function getDataLabel(product: ProviderProduct): string {
  if (product.productType === 'DAILY_PACK') {
    // Unlimited day passes have highSpeed = null.
    return product.highSpeed || 'Unlimited';
  }

  const total = Number(product.dataTotal);
  if (!Number.isNaN(total) && product.dataUnit) {
    return `${total}${product.dataUnit}`;
  }
  return product.dataTotal != null ? String(product.dataTotal) : 'Unknown';
}

/** Day passes: capped (1-3GB) vs Unlimited vs 100GB/day are separate families. */
function getFamily(product: ProviderProduct): string {
  if (product.productType !== 'DAILY_PACK') return 'plan';
  const label = getDataLabel(product);
  if (label === 'Unlimited') return 'unlimited';
  if (parseFloat(label) >= 100) return 'highcap';
  return 'capped';
}

/** Numeric sort key for a data label: 1GB < 3GB < 100GB < Unlimited. */
function labelRank(label: string): number {
  if (label === 'Unlimited') return Number.MAX_SAFE_INTEGER;
  const n = parseFloat(label);
  return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER - 1 : n;
}

function dataRank(product: ProviderProduct): number {
  return labelRank(getDataLabel(product));
}

function getDays(product: ProviderProduct): number {
  if (product.usagePeriod == null) {
    throw new Error(`Product ${product.productCode} is missing usagePeriod`);
  }
  return product.usagePeriod;
}

function createVariation(
  product: ProviderProduct,
  multiplier: number,
  usdToMyr: number,
): ListingVariation {
  return {
    productCode: product.productCode,
    dataLabel: getDataLabel(product),
    days: getDays(product),
    price: getPrice(product, multiplier, usdToMyr),
  };
}

function calculatePriceRatio(variations: ListingVariation[]): number {
  if (variations.length === 0) return 0;
  const prices = variations.map((v) => v.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === 0) return Infinity;
  return max / min;
}

/** Effective max ratio for a channel, after the optional safety margin. */
function effectiveMaxRatio(
  channel: Channel,
  margin: number,
): number | undefined {
  const limit = CHANNEL_RULES[channel].maxPriceRatio;
  return limit === undefined ? undefined : limit - margin;
}

/* ------------------------------------------------------------------ */
/* Listing construction                                                */
/* ------------------------------------------------------------------ */
function formatDaysForTitle(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);

  if (sorted.length === 0) {
    return '';
  }

  const parts: string[] = [];

  let start = sorted[0];
  let previous = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];

    if (current === previous + 1) {
      previous = current;
      continue;
    }

    const runLength = previous - start + 1;

    if (runLength >= 3) {
      parts.push(`${start}-${previous}`);
    } else {
      for (let day = start; day <= previous; day++) {
        parts.push(`${day}`);
      }
    }

    start = current;
    previous = current;
  }

  const runLength = previous - start + 1;

  if (runLength >= 3) {
    parts.push(`${start}-${previous}`);
  } else {
    for (let day = start; day <= previous; day++) {
      parts.push(`${day}`);
    }
  }

  return `${parts.join(', ')} Days`;
}

function buildTitle(
  countryLabel: string,
  productType: ProductType,
  variations: ListingVariation[],
): string {
  const typeLabel = productType === 'DAILY_PACK' ? 'Daily Pass' : 'Data Plan';

  const labels = [...new Set(variations.map((v) => v.dataLabel))].sort(
    (a, b) => labelRank(a) - labelRank(b),
  );

  const dataPart = labels.length === 1 ? labels[0] : labels.join('/');
  const days = variations.map(
    (v) => v.days,
  );

  const daysPart = formatDaysForTitle(days);
  return `${countryLabel} ${typeLabel}` + ` ${dataPart}, ${daysPart}`;
}

function makeListing(
  channel: Channel,
  countryKey: string,
  productType: ProductType,
  products: ProviderProduct[],
  multiplier: number,
  usdToMyr: number,
): GeneratedListing {
  // Order: tier 1 (data) first, then tier 2 (days).
  const variations = products
    .map((p) => ({ p, v: createVariation(p, multiplier, usdToMyr) }))
    .sort((a, b) => {
      const d = dataRank(a.p) - dataRank(b.p);
      return d !== 0 ? d : a.v.days - b.v.days;
    })
    .map((x) => x.v);

  const prices = variations.map((v) => v.price);
  const countryLabel = getCountryLabel(countryKey);

  return {
    channel,
    countryKey,
    countryLabel,
    productType,
    title: buildTitle(countryLabel, productType, variations),

    tier1Name:
    new Set(variations.map((v) => v.dataLabel)).size > 1
        ? productType === 'DAILY_PACK'
        ? 'Data per day'
        : 'Data'
        : 'Days',

    tier2Name:
    new Set(variations.map((v) => v.dataLabel)).size > 1
        ? 'Days'
        : '',

    variations,
    minPrice: Math.min(...prices),
    maxPrice: Math.max(...prices),
    priceRatio: calculatePriceRatio(variations),
  };
}

/* ------------------------------------------------------------------ */
/* Marketplace splitting: full-grid rectangle planner                  */
/* ------------------------------------------------------------------ */

function satisfiesRules(
  products: ProviderProduct[],
  channel: Channel,
  multiplier: number,
  usdToMyr: number,
  margin: number,
): boolean {
  const rules = CHANNEL_RULES[channel];

  if (products.length === 0) return false;
  if (products.length > rules.maxSkus) return false;

  // Every listing is modelled as Data x Days, i.e. exactly two tiers.
  if (rules.maxVariationTiers < 2) return false;

  const maxRatio = effectiveMaxRatio(channel, margin);
  if (maxRatio !== undefined) {
    const variations = products.map((p) =>
      createVariation(p, multiplier, usdToMyr),
    );
    if (calculatePriceRatio(variations) > maxRatio) return false;
  }

  return true;
}

function splitMarketplaceProducts(
  products: ProviderProduct[],
  channel: Channel,
  multiplier: number,
  usdToMyr: number,
  margin: number,
): ProviderProduct[][] {
  // rows = distinct data tiers, columns = distinct day counts (both numeric)
  const rows = [...new Set(products.map(dataRank))].sort((a, b) => a - b);
  const cols = [...new Set(products.map(getDays))].sort((a, b) => a - b);

  // Defensive: the planner assumes a complete grid with no duplicate cells.
  const cellKeys = new Set(products.map((p) => `${dataRank(p)}|${getDays(p)}`));
  if (cellKeys.size !== products.length) {
    throw new Error(
      `Duplicate (data, days) combination in a ${channel} group; ` +
        `cannot build a grid`,
    );
  }
  if (cellKeys.size !== rows.length * cols.length) {
    throw new Error(
      `Incomplete grid in a ${channel} group ` +
        `(${cellKeys.size} cells, expected ${rows.length * cols.length})`,
    );
  }

  const pick = (r: number[], c: number[]) =>
    products.filter(
      (p) => r.includes(dataRank(p)) && c.includes(getDays(p)),
    );

  const fits = (r: number[], c: number[]) =>
    satisfiesRules(pick(r, c), channel, multiplier, usdToMyr, margin);

  // For one band of data rows: cut day ranges left-to-right (greedy = optimal).
  const segments = (r: number[]): ProviderProduct[][] | null => {
    const out: ProviderProduct[][] = [];
    let i = 0;
    while (i < cols.length) {
      let j = i;
      while (j < cols.length && fits(r, cols.slice(i, j + 1))) j++;
      if (j === i) return null; // even a single column does not fit
      out.push(pick(r, cols.slice(i, j)));
      i = j;
    }
    return out;
  };

  // DP over row bands: fewest listings needed to cover rows a..end.
  // Tie-break: when two layouts need the same number of listings, prefer the
  // one with FEWER data bands, i.e. keep all data tiers together and split by
  // days instead.
  type Plan = { listings: ProviderProduct[][]; bands: number };
  const memo = new Map<number, Plan>();
  const best = (a: number): Plan => {
    if (a === rows.length) return { listings: [], bands: 0 };
    const cached = memo.get(a);
    if (cached) return cached;

    let result: Plan | null = null;
    for (let b = a + 1; b <= rows.length; b++) {
      const seg = segments(rows.slice(a, b));
      if (!seg) break; // taller bands can only be worse
      const rest = best(b);
      const candidate: Plan = {
        listings: [...seg, ...rest.listings],
        bands: 1 + rest.bands,
      };
      if (
        !result ||
        candidate.listings.length < result.listings.length ||
        (candidate.listings.length === result.listings.length &&
          candidate.bands < result.bands)
      ) {
        result = candidate;
      }
    }

    if (!result) {
      throw new Error(
        `Unable to create a valid ${channel} listing for data tier index ${a}`,
      );
    }
    memo.set(a, result);
    return result;
  };

  return best(0).listings;
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

export function validateListing(
  listing: GeneratedListing,
  margin = 0,
): void {
  const rules = CHANNEL_RULES[listing.channel];

  if (listing.variations.length === 0) {
    throw new Error(`${listing.title} has no variations`);
  }

  if (listing.variations.length > rules.maxSkus) {
    throw new Error(
      `${listing.title} exceeds ${listing.channel} SKU limit ` +
        `(${listing.variations.length} > ${rules.maxSkus})`,
    );
  }

  const maxRatio = effectiveMaxRatio(listing.channel, margin);
  if (maxRatio !== undefined && listing.priceRatio > maxRatio) {
    throw new Error(
      `${listing.title} exceeds ${listing.channel} price ratio: ` +
        `${listing.priceRatio.toFixed(2)}x`,
    );
  }

  const tierCount = [listing.tier1Name, listing.tier2Name].filter(
    Boolean,
    ).length;

    if (tierCount < 1 || tierCount > rules.maxVariationTiers) {
    throw new Error(
        `${listing.title} has invalid variation tier count: ${tierCount}`,
    );
    }

  // Full-grid check: |data values| x |day values| must equal the SKU count.
  const dataValues = new Set(listing.variations.map((v) => v.dataLabel)).size;
  const dayValues = new Set(listing.variations.map((v) => v.days)).size;
  if (dataValues * dayValues !== listing.variations.length) {
    throw new Error(
      `${listing.title} is not a full ${dataValues} x ${dayValues} grid ` +
        `(${listing.variations.length} variations)`,
    );
  }
}

/** Every provider product must appear in exactly one listing. */
export function assertCoverage(
  products: ProviderProduct[],
  listings: GeneratedListing[],
): void {
  const seen = new Map<string, number>();
  for (const l of listings) {
    for (const v of l.variations) {
      seen.set(v.productCode, (seen.get(v.productCode) ?? 0) + 1);
    }
  }

  const missing = products.filter((p) => !seen.has(p.productCode));
  const duplicated = [...seen.entries()].filter(([, n]) => n > 1);

  if (missing.length || duplicated.length) {
    throw new Error(
      `Coverage failed: ${missing.length} missing, ` +
        `${duplicated.length} duplicated`,
    );
  }
}

/* ------------------------------------------------------------------ */
/* Public entry point                                                  */
/* ------------------------------------------------------------------ */

export function buildListings(
  products: ProviderProduct[],
  channel: Channel,
  options?: BuildOptions,
): GeneratedListing[] {
  const multiplier = options?.multiplier ?? DEFAULT_MULTIPLIER;
  const usdToMyr = options?.usdToMyr ?? DEFAULT_USD_TO_MYR;
  const margin = options?.ratioSafetyMargin ?? 0;
  const separateTopTier = options?.separateTopTier ?? channel === 'SHOPEE';

  // Step 1: country + product type (assignment requirement).
  const groups = new Map<string, ProviderProduct[]>();
  for (const product of products) {
    const family = separateTopTier ? getFamily(product) : 'all';
    const key = `${getCountryKey(product)}:${product.productType}:${family}`;
    const existing = groups.get(key);
    if (existing) existing.push(product);
    else groups.set(key, [product]);
  }

  const listings: GeneratedListing[] = [];

  for (const [groupKey, groupProducts] of groups.entries()) {
    const [countryKey, productType] = groupKey.split(':') as [
      string,
      ProductType,
    ];

    // Website: no marketplace limits, keep the whole group together.
    if (channel === 'WEBSITE') {
      const listing = makeListing(
        channel,
        countryKey,
        productType,
        groupProducts,
        multiplier,
        usdToMyr,
      );
      validateListing(listing);
      listings.push(listing);
      continue;
    }

    // Shopee / Lazada: partition the grid into valid rectangles.
    const buckets = splitMarketplaceProducts(
      groupProducts,
      channel,
      multiplier,
      usdToMyr,
      margin,
    );

    for (const bucket of buckets) {
      const listing = makeListing(
        channel,
        countryKey,
        productType,
        bucket,
        multiplier,
        usdToMyr,
      );
      validateListing(listing, margin);
      listings.push(listing);
    }
  }

  assertCoverage(products, listings);

  // Stable, readable order: country, type, then data tier, then days.
  return listings.sort((a, b) => {
    const c = a.countryLabel.localeCompare(b.countryLabel);
    if (c !== 0) return c;
    const t = a.productType.localeCompare(b.productType);
    if (t !== 0) return t;
    const minData = (l: GeneratedListing) =>
      Math.min(...l.variations.map((v) => labelRank(v.dataLabel)));
    const d = minData(a) - minData(b);
    if (d !== 0) return d;
    const minDays = (l: GeneratedListing) =>
      Math.min(...l.variations.map((v) => v.days));
    return minDays(a) - minDays(b);
  });
}
