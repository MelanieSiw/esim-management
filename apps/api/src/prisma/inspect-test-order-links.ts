import 'dotenv/config';
import { db } from './db.js';

const products = await db.orm.public.ProviderProduct.all();

const testProductCodes = new Set(
  products
    .filter(
      (product) =>
        product.productCode.startsWith('TEST-') ||
        product.productCode.startsWith('E2E-PRODUCT-'),
    )
    .map((product) => product.productCode),
);

const variations = await db.orm.public.ListingVariation.all();

const testVariations = variations.filter((variation) =>
  testProductCodes.has(variation.productCode),
);

let linkedOrderItems = 0;

for (const variation of testVariations) {
  const orderItems = await db.orm.public.OrderItem
    .where({ listingVariationId: variation.id })
    .all();

  if (orderItems.length > 0) {
    linkedOrderItems += orderItems.length;

    console.log(
      `Variation ${variation.id} -> ${orderItems.length} OrderItem(s)`,
    );

    for (const item of orderItems) {
      console.log(`   OrderItem: ${item.id}`);
    }
  }
}

console.log(`Test variations: ${testVariations.length}`);
console.log(`Linked OrderItems: ${linkedOrderItems}`);
