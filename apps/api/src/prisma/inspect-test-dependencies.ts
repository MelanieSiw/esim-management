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

const refunds = await db.orm.public.Refund.all();
const testRefunds = refunds.filter((refund) =>
  testOrderItemIds.has(refund.orderItemId),
);

const credits = await db.orm.public.ProviderCredit.all();
const testCredits = credits.filter((credit) =>
  purchaseIds.has(credit.providerPurchaseId),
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

const channels = await db.orm.public.Channel.all();

const testChannelIds = new Set(
  testListings.map((listing) => listing.channelId),
);

const testChannels = channels.filter((channel) =>
  testChannelIds.has(channel.id),
);

console.log(
  JSON.stringify(
    {
      testProducts: testProductCodes.size,
      testListings: testListings.length,
      testVariations: testVariations.length,
      testOrderItems: testOrderItems.length,
      testPurchases: testPurchases.length,
      testEsims: testEsims.length,
      testRefunds: testRefunds.length,
      testProviderCredits: testCredits.length,
      testWebhookEvents: testWebhookEvents.length,
      testChannels: testChannels.map((channel) => ({
        id: channel.id,
        code: channel.code,
        name: channel.name,
      })),
    },
    null,
    2,
  ),
);
