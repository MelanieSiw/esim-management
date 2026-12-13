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

const testOrderIds = new Set<string>();

for (const variation of testVariations) {
  const items = await db.orm.public.OrderItem
    .where({ listingVariationId: variation.id })
    .all();

  for (const item of items) {
    testOrderIds.add(item.orderId);
  }
}

console.log(`Test orders referenced: ${testOrderIds.size}`);

for (const orderId of testOrderIds) {
  const order = await db.orm.public.Order
    .where({ id: orderId })
    .first();

  const items = await db.orm.public.OrderItem
    .where({ orderId })
    .all();

  console.log(
    JSON.stringify(
      {
        orderId,
        channelOrderId: order?.channelOrderId,
        status: order?.status,
        itemCount: items.length,
        items: items.map((item) => ({
          id: item.id,
          listingVariationId: item.listingVariationId,
          quantity: item.quantity,
        })),
      },
      null,
      2,
    ),
  );
}
