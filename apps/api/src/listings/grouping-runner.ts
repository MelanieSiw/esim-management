import 'dotenv/config';

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildListings,
  type ProviderProduct,
  type Channel,
} from './grouping.js';

type ProviderResponse = {
  code: string;
  msg: string;
  data: {
    total: number;
    list: ProviderProduct[];
  };
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const productsPath = path.resolve(
  __dirname,
  '../../../../data/provider-products.json',
);

async function loadProducts(): Promise<ProviderProduct[]> {
  const raw = await readFile(productsPath, 'utf-8');

  const response = JSON.parse(raw) as ProviderResponse;

  if (response.code !== '0000') {
    throw new Error(
      `Provider catalogue returned ${response.code}: ${response.msg}`,
    );
  }

  if (response.data.list.length !== response.data.total) {
    throw new Error(
      `Expected ${response.data.total} products, ` +
        `found ${response.data.list.length}`,
    );
  }

  return response.data.list;
}

function printListings(
  channel: Channel,
  listings: ReturnType<typeof buildListings>,
): void {
  console.log('');
  console.log('='.repeat(90));
  console.log(`${channel} — ${listings.length} listings`);
  console.log('='.repeat(90));

  for (const [index, listing] of listings.entries()) {
    console.log('');
    console.log(
      `${index + 1}. ${listing.title}`,
    );

    console.log(
      `   Type: ${listing.productType}`,
    );

    console.log(
      `   SKUs: ${listing.variations.length}`,
    );

    console.log(
      `   Price: RM${listing.minPrice.toFixed(2)} ` +
        `- RM${listing.maxPrice.toFixed(2)}`,
    );

    console.log(
      `   Price ratio: ${listing.priceRatio.toFixed(2)}x`,
    );

    console.log(
    `   Tiers: ${
        listing.tier2Name
        ? `${listing.tier1Name} × ${listing.tier2Name}`
        : listing.tier1Name
    }`,
    );
  }
}

function validateCoverage(
  products: ProviderProduct[],
  listings: ReturnType<typeof buildListings>,
): void {
  const sourceCodes = new Set(
    products.map((product) => product.productCode),
  );

  const listingCodes = new Set<string>();

  for (const listing of listings) {
    for (const variation of listing.variations) {
      if (listingCodes.has(variation.productCode)) {
        throw new Error(
          `Product appears in multiple listings: ${variation.productCode}`,
        );
      }

      listingCodes.add(variation.productCode);
    }
  }

  const missing = [...sourceCodes].filter(
    (code) => !listingCodes.has(code),
  );

  const extra = [...listingCodes].filter(
    (code) => !sourceCodes.has(code),
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing ${missing.length} products from listings`,
    );
  }

  if (extra.length > 0) {
    throw new Error(
      `Found ${extra.length} unknown products in listings`,
    );
  }

  console.log(
    `✓ Coverage passed: ${listingCodes.size}/${sourceCodes.size} products`,
  );
}

async function main(): Promise<void> {
  const products = await loadProducts();

  console.log(
    `Loaded ${products.length} provider products.`,
  );

  const channels: Channel[] = [
    'WEBSITE',
    'LAZADA',
    'SHOPEE',
  ];

  for (const channel of channels) {
    const options =
    channel === 'SHOPEE'
      ? {
          ratioSafetyMargin: 0.5,
          separateTopTier: true,
        }
      : channel === 'WEBSITE'
        ? {
            separateTopTier: true,
          }
        : undefined;
        
    const listings = buildListings(
      products,
      channel,
      options
    );

    printListings(
      channel,
      listings,
    );

    validateCoverage(
      products,
      listings,
    );
  }

  console.log('');
  console.log('🎉 Grouping validation complete.');
}

main().catch((error) => {
  console.error('');
  console.error('❌ Grouping validation failed.');
  console.error(error);
  process.exitCode = 1;
});