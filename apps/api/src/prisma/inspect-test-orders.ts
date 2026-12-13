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

let totalOrderItems = 0;

for (const variation of testVariations) {
  const orderItems = await db.orm.public.OrderItem
    .where({ listingVariationId: variation.id })
    .all();

  for (const item of orderItems) {
    totalOrderItems++;

    const purchases = await db.orm.public.ProviderPurchase
      .where({ orderItemId: item.id })
      .all();

    const refunds = await db.orm.public.Refund
      .where({ orderItemId: item.id })
      .all();

    const order = await db.orm.public.Order
      .where({ id: item.orderId })
      .first();

    console.log(
      JSON.stringify(
        {
          orderId: item.orderId,
          channelOrderId: order?.channelOrderId,
          orderStatus: order?.status,
          orderItemId: item.id,
          quantity: item.quantity,
          providerPurchases: purchases.map((purchase) => ({
            id: purchase.id,
            status: purchase.status,
            providerOrderNo: purchase.providerOrderNo,
          })),
          refunds: refunds.map((refund) => ({
            id: refund.id,
            status: refund.status,
          })),
        },
        null,
        2,
      ),
    );
  }
}

console.log(`Test variations: ${testVariations.length}`);
console.log(`Linked OrderItems: ${totalOrderItems}`);
