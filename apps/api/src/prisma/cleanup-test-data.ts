import 'dotenv/config';
import { db } from './db.js';

const products = await db.orm.public.ProviderProduct.all();

const testProducts = products.filter(
  (product) =>
    product.productCode.startsWith('TEST-') ||
    product.productCode.startsWith('E2E-PRODUCT-') ||
    product.productCode.startsWith('REFUND-'),
);

const testProductCodes = new Set(
  testProducts.map((product) => product.productCode),
);

const variations = await db.orm.public.ListingVariation.all();

const testVariations = variations.filter((variation) =>
  testProductCodes.has(variation.productCode),
);

const testVariationIds = new Set(testVariations.map((v) => v.id));

const orderItems = await db.orm.public.OrderItem.all();

const testOrderItems = orderItems.filter((item) =>
  testVariationIds.has(item.listingVariationId),
);

const testOrderItemIds = new Set(testOrderItems.map((item) => item.id));

const purchases = await db.orm.public.ProviderPurchase.all();

const testPurchases = purchases.filter((purchase) =>
  testOrderItemIds.has(purchase.orderItemId),
);

const purchaseIds = new Set(testPurchases.map((p) => p.id));

const esims = await db.orm.public.ESIM.all();

const testEsims = esims.filter((esim) =>
  purchaseIds.has(esim.providerPurchaseId),
);

const webhookEvents = await db.orm.public.WebhookEvent.all();

const testIdempotencyKeys = new Set(
  testPurchases.map((purchase) => purchase.idempotencyKey),
);

const testWebhookEvents = webhookEvents.filter((event) =>
  [...testIdempotencyKeys].some((key) =>
    event.eventKey.includes(key),
  ),
);

const listings = await db.orm.public.Listing.all();

const testListingIds = new Set(
  testVariations.map((variation) => variation.listingId),
);

const testListings = listings.filter((listing) =>
  testListingIds.has(listing.id),
);

const testListingIdsSet = new Set(testListings.map((listing) => listing.id));

const channels = await db.orm.public.Channel.all();

const testChannels = channels.filter((channel) =>
  channel.code.startsWith('TEST-') ||
  channel.code.startsWith('E2E-'),
);

console.log('Cleanup plan:');
console.log(`  Provider products: ${testProducts.length}`);
console.log(`  Listings:          ${testListings.length}`);
console.log(`  Variations:        ${testVariations.length}`);
console.log(`  Order items:       ${testOrderItems.length}`);
console.log(`  Provider purchases:${testPurchases.length}`);
console.log(`  eSIMs:             ${testEsims.length}`);
console.log(`  Webhook events:    ${testWebhookEvents.length}`);
console.log(`  Test channels:     ${testChannels.length}`);
console.log('');

await db.transaction(async (tx) => {
  // 1. Webhook events have no FK to purchases, but remove test events first.
  for (const event of testWebhookEvents) {
    await tx.orm.public.WebhookEvent
      .where({ id: event.id })
      .delete();
  }

  // 2. eSIM belongs to ProviderPurchase.
  for (const esim of testEsims) {
    await tx.orm.public.ESIM
      .where({ id: esim.id })
      .delete();
  }

  // 3. ProviderPurchase may have ProviderCredit / Refund children.
  //    We verified both collections are empty for the test data,
  //    so there is nothing to delete here.

  // 4. ProviderPurchase -> OrderItem.
  for (const purchase of testPurchases) {
    await tx.orm.public.ProviderPurchase
      .where({ id: purchase.id })
      .delete();
  }

  // 5. OrderItem -> Order.
  for (const item of testOrderItems) {
    await tx.orm.public.OrderItem
      .where({ id: item.id })
      .delete();
  }

  // 6. Delete the now-empty test orders.
  const orders = await tx.orm.public.Order.all();

  const testOrderIds = new Set(
    testOrderItems
      .map((item) => item.orderId)
      .filter(Boolean),
  );

  for (const order of orders) {
    if (testOrderIds.has(order.id)) {
      await tx.orm.public.Order
        .where({ id: order.id })
        .delete();
    }
  }

  // 7. ListingVariation -> Listing.
  for (const variation of testVariations) {
    await tx.orm.public.ListingVariation
      .where({ id: variation.id })
      .delete();
  }

  // 8. Delete the test listings.
  for (const listing of testListings) {
    await tx.orm.public.Listing
      .where({ id: listing.id })
      .delete();
  }

  // 9. Delete test channels only if they are now unused.
  for (const channel of testChannels) {
    const remainingListings = await tx.orm.public.Listing
      .where({ channelId: channel.id })
      .all();

    const remainingOrders = await tx.orm.public.Order
      .where({ channelId: channel.id })
      .all();

    if (
      remainingListings.length === 0 &&
      remainingOrders.length === 0
    ) {
      await tx.orm.public.Channel
        .where({ id: channel.id })
        .delete();
    }
  }

  // 10. Finally delete the test provider products.
  for (const product of testProducts) {
    await tx.orm.public.ProviderProduct
      .where({ productCode: product.productCode })
      .delete();
  }
});

const remainingProducts = await db.orm.public.ProviderProduct.all();

const remainingTestProducts = remainingProducts.filter(
  (product) =>
    product.productCode.startsWith('TEST-') ||
    product.productCode.startsWith('E2E-PRODUCT-') ||
    product.productCode.startsWith('REFUND-'),
);

const remainingTestVariations = (
  await db.orm.public.ListingVariation.all()
).filter((variation) =>
  remainingTestProducts.some(
    (product) => product.productCode === variation.productCode,
  ),
);

console.log('');
console.log('Cleanup complete.');
console.log(`Remaining provider products: ${remainingProducts.length}`);
console.log(`Remaining test products:     ${remainingTestProducts.length}`);
console.log(`Remaining test variations:   ${remainingTestVariations.length}`);

if (remainingProducts.length !== 570) {
  throw new Error(
    `Expected 570 provider products after cleanup, found ${remainingProducts.length}.`,
  );
}

if (remainingTestProducts.length !== 0) {
  throw new Error(
    `Test products still remain: ${remainingTestProducts.length}`,
  );
}
