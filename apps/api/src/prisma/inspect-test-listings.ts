import 'dotenv/config';
import { db } from './db.js';

const products = await db.orm.public.ProviderProduct.all();

const testProducts = products.filter(
  (product) =>
    product.productCode.startsWith('TEST-') ||
    product.productCode.startsWith('E2E-PRODUCT-'),
);

const testProductCodes = new Set(
  testProducts.map((product) => product.productCode),
);

const variations = await db.orm.public.ListingVariation.all();

const testVariations = variations.filter((variation) =>
  testProductCodes.has(variation.productCode),
);

const listingIds = [...new Set(testVariations.map((v) => v.listingId))];

console.log(`Test listings referenced: ${listingIds.length}`);

for (const listingId of listingIds) {
  const listing = await db.orm.public.Listing
    .where({ id: listingId })
    .first();

  const listingVariations = await db.orm.public.ListingVariation
    .where({ listingId })
    .all();

  console.log(
    JSON.stringify(
      {
        listingId,
        title: listing?.title,
        channelId: listing?.channelId,
        variationCount: listingVariations.length,
        productCodes: listingVariations.map((v) => v.productCode),
      },
      null,
      2,
    ),
  );
}
