import 'dotenv/config';
import { db } from './db.js';

const products = await db.orm.public.ProviderProduct.all();

const testProducts = products.filter(
  (product) =>
    product.productCode.startsWith('TEST-') ||
    product.productCode.startsWith('E2E-PRODUCT-'),
);

console.log(`Test products: ${testProducts.length}`);

for (const product of testProducts) {
  const variations = await db.orm.public.ListingVariation
    .where({ productCode: product.productCode })
    .all();

  console.log(
    product.productCode,
    `-> ${variations.length} listing variation(s)`,
  );

  for (const variation of variations) {
    console.log(
      `   variation=${variation.id} listing=${variation.listingId}`,
    );
  }
}
