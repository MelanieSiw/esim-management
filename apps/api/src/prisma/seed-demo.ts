import { randomUUID } from 'node:crypto';

import { db } from './db.js';

const DEMO_PREFIX = 'DEMO-';
const FX_RATE = '4.000000';

type ChannelCode = 'WEBSITE' | 'SHOPEE_MY' | 'LAZADA_MY';

type DemoOrder = {
  channel: ChannelCode;
  channelOrderId: string;
  settlement: string;
  source: string;
  sellingPrice: string;
  providerCost: string;
  quantity?: number;
  destination: string;
};

const demoOrders: DemoOrder[] = [
  {
    channel: 'WEBSITE',
    channelOrderId: 'DEMO-WEB-1001',
    settlement: '58.00',
    source: 'Website payment settlement',
    sellingPrice: '58.00',
    providerCost: '8.0000',
    destination: 'CN',
  },
  {
    channel: 'WEBSITE',
    channelOrderId: 'DEMO-WEB-1002',
    settlement: '42.00',
    source: 'Website payment settlement',
    sellingPrice: '42.00',
    providerCost: '5.5000',
    destination: 'SG',
  },
  {
    channel: 'WEBSITE',
    channelOrderId: 'DEMO-WEB-1003',
    settlement: '75.00',
    source: 'Website payment settlement',
    sellingPrice: '75.00',
    providerCost: '12.0000',
    destination: 'TH',
    quantity: 2,
  },
  {
    channel: 'SHOPEE_MY',
    channelOrderId: 'DEMO-SHP-2001',
    settlement: '48.00',
    source: 'Shopee settlement report',
    sellingPrice: '55.00',
    providerCost: '7.0000',
    destination: 'CN',
  },
  {
    channel: 'SHOPEE_MY',
    channelOrderId: 'DEMO-SHP-2002',
    settlement: '86.00',
    source: 'Shopee settlement report',
    sellingPrice: '92.00',
    providerCost: '11.0000',
    destination: 'HK+MO',
    quantity: 2,
  },
  {
    channel: 'LAZADA_MY',
    channelOrderId: 'DEMO-LZD-3001',
    settlement: '63.00',
    source: 'Lazada settlement report',
    sellingPrice: '68.00',
    providerCost: '8.5000',
    destination: 'VN',
  },
  {
    channel: 'LAZADA_MY',
    channelOrderId: 'DEMO-LZD-3002',
    settlement: '39.00',
    source: 'Lazada settlement report',
    sellingPrice: '45.00',
    providerCost: '5.0000',
    destination: 'SG',
  },
];

/**
 * Activate only the listings required by the demo orders.
 *
 * Catalogue imports remain DRAFT by default. The demo seed explicitly
 * activates the destinations needed to demonstrate order creation,
 * fulfilment, refunds and reporting.
 */
async function activateDemoListings() {
  const demoDestinations = [
    ...new Set(demoOrders.map((order) => order.destination)),
  ];

  const listings = await db.orm.public.Listing
    .where({})
    .all();

  let activated = 0;

  for (const listing of listings) {
    if (
      demoDestinations.includes(
        String(listing.destination),
      ) &&
      listing.status !== 'ACTIVE'
    ) {
      await db.orm.public.Listing
        .where({
          id: listing.id,
        })
        .update({
          status: 'ACTIVE',
        });

      activated++;
    }
  }

  console.log(
    `Activated ${activated} demo listings.`,
  );
}

async function findVariation(
  channelId: string,
  destination: string,
) {
  const listings = await db.orm.public.Listing
    .where({ channelId })
    .all();

  const matchingListings = listings.filter(
    (listing) =>
      listing.status === 'ACTIVE' &&
      String(listing.destination).toLowerCase() ===
        destination.toLowerCase(),
  );

  for (const listing of matchingListings) {
    const variations =
      await db.orm.public.ListingVariation
        .where({
          listingId: listing.id,
        })
        .all();

    const activeVariation = variations.find(
      (variation) =>
        variation.isActive !== false,
    );

    if (activeVariation) {
      return activeVariation;
    }
  }

  throw new Error(
    `No active ${destination} variation found for channel ${channelId}`,
  );
}

async function seedOrder(
  demoOrder: DemoOrder,
  index: number,
) {
  const channel =
    await db.orm.public.Channel
      .where({
        code: demoOrder.channel,
      })
      .first();

  if (!channel) {
    throw new Error(
      `Channel ${demoOrder.channel} not found`,
    );
  }

  const existing =
    await db.orm.public.Order
      .where({
        channelId: channel.id,
        channelOrderId:
          demoOrder.channelOrderId,
      })
      .first();

  if (existing) {
    const existingItems =
      await db.orm.public.OrderItem
        .where({
          orderId: existing.id,
        })
        .all();

    for (const item of existingItems) {
      const purchases =
        await db.orm.public.ProviderPurchase
          .where({
            orderItemId: item.id,
          })
          .all();

      for (const purchase of purchases) {
        const existingEsim =
          await db.orm.public.ESIM
            .where({
              providerPurchaseId: purchase.id,
            })
            .first();

        if (existingEsim) {
          await db.orm.public.ESIM
            .where({
              id: existingEsim.id,
            })
            .update({
              qrCode: `LPA:1$demo.provider.test$${demoOrder.channelOrderId}`,
              lpaCode: `LPA:1$demo.provider.test$${demoOrder.channelOrderId}`,
            });

          console.log(
            `Repaired ${demoOrder.channelOrderId} demo LPA`,
          );
        }
      }
    }

    console.log(
      `Skipped existing ${demoOrder.channelOrderId}`,
    );

    return existing;
  }

  const variation = await findVariation(
    channel.id,
    demoOrder.destination,
  );

  const quantity = demoOrder.quantity ?? 1;

  const order = await db.orm.public.Order.create({
    channelId: channel.id,
    channelOrderId:
      demoOrder.channelOrderId,
    currency: 'MYR',
    totalAmount: demoOrder.sellingPrice,
    channelGrossAmount: demoOrder.sellingPrice,
    channelFeeAmount: '0.00',
    channelNetAmount:
      demoOrder.settlement,
    channelSettlementSource:
      demoOrder.source,
    status: 'COMPLETED',
  });

  const orderItem =
    await db.orm.public.OrderItem.create({
      orderId: order.id,
      listingVariationId: variation.id,
      quantity,
      unitSellingPrice:
        demoOrder.sellingPrice,
      providerUnitCost:
        demoOrder.providerCost,
      exchangeRate: FX_RATE,
      currency: 'MYR',
      providerCurrency: 'USD',
    });

  for (
    let unitIndex = 1;
    unitIndex <= quantity;
    unitIndex++
  ) {
    const purchase =
      await db.orm.public.ProviderPurchase.create({
        orderItemId: orderItem.id,
        unitIndex,
        idempotencyKey:
          `${DEMO_PREFIX}${randomUUID()}`,
        providerOrderNo:
          `${DEMO_PREFIX}PROVIDER-${index}-${unitIndex}`,
        status: 'ISSUED',
        attempts: 1,
        completedAt: new Date(),
      });

    await db.orm.public.ESIM.create({
      providerPurchaseId: purchase.id,
      status: 'ISSUED',
      iccid:
        `89860${Date.now()}${index}${unitIndex}`,
      qrCode:
        `LPA:1$demo.provider.test$${index}${unitIndex}`,
      lpaCode:
        `LPA:1$demo.provider.test$${index}${unitIndex}`,
    });
  }

  console.log(
    `Created ${demoOrder.channelOrderId} | ${demoOrder.channel} | RM${demoOrder.settlement}`,
  );

  return order;
}

async function main() {
  console.log('Seeding demo orders...\n');

  // Imported catalogue listings are DRAFT by default.
  // Activate only destinations required for this controlled demo.
  await activateDemoListings();

  for (
    let index = 0;
    index < demoOrders.length;
    index++
  ) {
    await seedOrder(
      demoOrders[index]!,
      index + 1,
    );
  }

  /*
   * Buyer refund:
   * DEMO-WEB-1002 receives a partial RM10 refund.
   *
   * Provider credit:
   * DEMO-SHP-2001 receives a USD2 provider credit.
   *
   * These are intentionally separate financial events.
   */

  const refundOrder =
    await db.orm.public.Order
      .where({
        channelOrderId: 'DEMO-WEB-1002',
      })
      .first();

  if (refundOrder) {
    const refundItem =
      await db.orm.public.OrderItem
        .where({
          orderId: refundOrder.id,
        })
        .first();

    if (refundItem) {
      const refundPurchase =
        await db.orm.public.ProviderPurchase
          .where({
            orderItemId: refundItem.id,
          })
          .first();

      if (refundPurchase) {
        const existingRefund =
          await db.orm.public.Refund
            .where({
              providerPurchaseId:
                refundPurchase.id,
            })
            .first();

        if (!existingRefund) {
        await db.orm.public.Refund.create({
            orderId: refundOrder.id,
            providerPurchaseId: refundPurchase.id,
            orderItemId: refundItem.id,
            amount: '10.00',
            source: 'WEBSITE',
            status: 'COMPLETED',
            refundedAt: new Date(),
        });
        console.log('Created DEMO-WEB-1002 partial refund: RM10.00');
        } else if (existingRefund.status !== 'COMPLETED') {
        await db.orm.public.Refund.where({
            id: existingRefund.id,
        }).update({
            status: 'COMPLETED',
            refundedAt: existingRefund.refundedAt ?? new Date(),
        });
        console.log('Repaired DEMO-WEB-1002 partial refund: RM10.00');
        }
      }
    }
  }

  const providerCreditOrder =
    await db.orm.public.Order
      .where({
        channelOrderId: 'DEMO-SHP-2001',
      })
      .first();

  if (providerCreditOrder) {
    const creditItem =
      await db.orm.public.OrderItem
        .where({
          orderId: providerCreditOrder.id,
        })
        .first();

    if (creditItem) {
      const creditPurchase =
        await db.orm.public.ProviderPurchase
          .where({
            orderItemId: creditItem.id,
          })
          .first();

      if (creditPurchase) {
        const existingCredit =
          await db.orm.public.ProviderCredit
            .where({
              providerPurchaseId:
                creditPurchase.id,
            })
            .first();

        if (!existingCredit) {
        await db.orm.public.ProviderCredit.create({
            providerPurchaseId: creditPurchase.id,
            amount: '2.0000',
            currency: 'USD',
            status: 'RECORDED',
            reference: 'DEMO-SHP-2001-CREDIT',
            creditedAt: new Date(),
        });
        console.log('Created DEMO-SHP-2001 provider credit: USD2.00');
        } else if (existingCredit.status !== 'RECORDED') {
        await db.orm.public.ProviderCredit.where({
            id: existingCredit.id,
        }).update({
            status: 'RECORDED',
            creditedAt: existingCredit.creditedAt ?? new Date(),
        });
        console.log('Repaired DEMO-SHP-2001 provider credit: USD2.00');
        }
      }
    }
  }

  console.log('\nDemo seed complete.');
}

main().catch((error) => {
  console.error('\nDemo seed failed:');
  console.error(error);
  process.exitCode = 1;
});