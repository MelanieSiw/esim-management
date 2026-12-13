import { BadRequestException } from '@nestjs/common';
import { jest } from '@jest/globals';

import { db } from '../prisma/db.js';
import { RefundsService } from './refunds.service.js';

describe('RefundsService', () => {
  const service = new RefundsService();

  let providerPurchaseId: string;
  let orderItemId: string;
  let esimId: string;

  beforeEach(async () => {
    const channel = await db.orm.public.Channel.create({
      id: crypto.randomUUID(),
      code: `WEBSITE-${crypto.randomUUID()}`,
      name: 'Website',
    });

    const productCode = `REFUND-${crypto.randomUUID()}`;

    const product = await db.orm.public.ProviderProduct.create({
    productCode,
    productName: 'Refund Test Product',
    productType: 'DATA_PACK',
    countryCodeList: ['MY'],
    netPrice: '2.0000',
    dataLimited: 'false',
    activeType: 'IMMEDIATE',
    });

    const listing = await db.orm.public.Listing.create({
      id: crypto.randomUUID(),
      channelId: channel.id,
      title: `Refund Test Listing ${crypto.randomUUID()}`,
      destination: 'MY',
      productType: 'DATA_PACK',
      variationTierCount: 1,
      skuCount: 1,
      status: 'ACTIVE',
    });

    const variation = await db.orm.public.ListingVariation.create({
      id: crypto.randomUUID(),
      listingId: listing.id,
      productCode: product.productCode,
      sku: `REFUND-SKU-${crypto.randomUUID()}`,
      displayName: 'Refund Test Variation',
      basePrice: '20.00',
      sellingPrice: '20.00',
      isActive: true,
    });

    const order = await db.orm.public.Order.create({
      id: crypto.randomUUID(),
      channelId: channel.id,
      channelOrderId: `REFUND-ORDER-${crypto.randomUUID()}`,
      status: 'PENDING',
      currency: 'MYR',
      totalAmount: '20.00',
    });

    const orderItem = await db.orm.public.OrderItem.create({
      id: crypto.randomUUID(),
      orderId: order.id,
      listingVariationId: variation.id,
      quantity: 1,
      unitSellingPrice: '20.00',
      providerUnitCost: '2.0000',
      exchangeRate: '4.000000',
      currency: 'MYR',
      providerCurrency: 'USD',
    });

    const purchase = await db.orm.public.ProviderPurchase.create({
      id: crypto.randomUUID(),
      orderItemId: orderItem.id,
      unitIndex: 1,
      idempotencyKey: `refund-test-${crypto.randomUUID()}`,
      status: 'ISSUED',
    });

    const esim = await db.orm.public.ESIM.create({
      id: crypto.randomUUID(),
      providerPurchaseId: purchase.id,
      iccid: `ICCID-${crypto.randomUUID()}`,
      qrCode: 'qr-test',
      lpaCode: 'lpa-test',
      status: 'ISSUED',
    });

    providerPurchaseId = purchase.id;
    orderItemId = orderItem.id;
    esimId = esim.id;
  });

afterEach(async () => {
    await db.orm.public.ProviderCredit
      .where({
        providerPurchaseId,
      })
      .deleteAll();

    await db.orm.public.Refund
      .where({
        providerPurchaseId,
      })
      .deleteAll();

    const orderItem =
      await db.orm.public.OrderItem
        .where({
          id: orderItemId,
        })
        .first();

    const orderId = orderItem?.orderId;
    const listingVariationId = orderItem?.listingVariationId;

    const variation =
      listingVariationId
        ? await db.orm.public.ListingVariation
            .where({
              id: listingVariationId,
            })
            .first()
        : null;

    const listingId = variation?.listingId;

    const listing =
      listingId
        ? await db.orm.public.Listing
            .where({
              id: listingId,
            })
            .first()
        : null;

    const channelId = listing?.channelId;

    const productCode = variation?.productCode;

    await db.orm.public.ESIM
      .where({
        id: esimId,
      })
      .delete();

    await db.orm.public.ProviderPurchase
      .where({
        id: providerPurchaseId,
      })
      .delete();

    await db.orm.public.OrderItem
      .where({
        id: orderItemId,
      })
      .delete();

    if (orderId) {
      await db.orm.public.Order
        .where({
          id: orderId,
        })
        .delete();
    }

    if (listingVariationId) {
      await db.orm.public.ListingVariation
        .where({
          id: listingVariationId,
        })
        .delete();
    }

    if (listingId) {
      await db.orm.public.Listing
        .where({
          id: listingId,
        })
        .delete();
    }

    if (productCode) {
      await db.orm.public.ProviderProduct
        .where({
          productCode,
        })
        .delete();
    }

    if (channelId) {
      const remainingListings =
        await db.orm.public.Listing
          .where({
            channelId,
          })
          .all();

      const remainingOrders =
        await db.orm.public.Order
          .where({
            channelId,
          })
          .all();

      if (
        remainingListings.length === 0 &&
        remainingOrders.length === 0
      ) {
        await db.orm.public.Channel
          .where({
            id: channelId,
          })
          .delete();
      }
    }
  });

  it('refunds an issued eSIM and revokes delivery', async () => {
    const refund = await service.createRefund({
      providerPurchaseId,
      amount: '20.00',
      source: 'WEBSITE',
      reason: 'Customer requested refund',
    });

    expect(refund.status).toBe('COMPLETED');
    expect(refund.amount).toBe('20.00');

    const purchase = await db.orm.public.ProviderPurchase
      .where({
        id: providerPurchaseId,
      })
      .first();

    const esim = await db.orm.public.ESIM
      .where({
        id: esimId,
      })
      .first();

    expect(purchase?.status).toBe('REFUNDED');
    expect(esim?.status).toBe('REVOKED');
    expect(esim?.revokedAt).not.toBeNull();
  });

  it('rejects a second refund for the same eSIM', async () => {
    await service.createRefund({
      providerPurchaseId,
      amount: '10.00',
      source: 'WEBSITE',
    });

    await expect(
      service.createRefund({
        providerPurchaseId,
        amount: '10.00',
        source: 'WEBSITE',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a refund greater than the unit selling price', async () => {
    await expect(
      service.createRefund({
        providerPurchaseId,
        amount: '20.01',
        source: 'WEBSITE',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('allows a partial refund', async () => {
    const refund = await service.createRefund({
      providerPurchaseId,
      amount: '5.00',
      source: 'WEBSITE',
      reason: 'Partial refund',
    });

    expect(refund.amount).toBe('5.00');
    expect(refund.status).toBe('COMPLETED');
  });

  it('records provider credit separately from the buyer refund', async () => {
    await service.createRefund({
      providerPurchaseId,
      amount: '20.00',
      source: 'WEBSITE',
    });

    const credit = await service.recordProviderCredit({
      providerPurchaseId,
      amount: '2.00',
      currency: 'USD',
      reference: 'PROVIDER-CREDIT-001',
      notes: 'Provider refunded the eSIM cost',
    });

    expect(credit.amount).toBe('2.0000');
    expect(credit.currency).toBe('USD');
    expect(credit.status).toBe('RECORDED');

    const refunds = await db.orm.public.Refund
      .where({
        providerPurchaseId,
      })
      .all();

    expect(refunds).toHaveLength(1);
    expect(refunds[0]?.amount).toBe('20.00');
  });

  it('allows a refund before the eSIM is activated', async () => {
    await db.orm.public.ESIM
        .where({ id: esimId })
        .update({
        status: 'PENDING',
        iccid: null,
        qrCode: null,
        lpaCode: null,
        });

    await db.orm.public.ProviderPurchase
        .where({ id: providerPurchaseId })
        .update({
        status: 'AWAITING_WEBHOOK',
        });

    const refund = await service.createRefund({
        providerPurchaseId,
        amount: '20.00',
        source: 'WEBSITE',
        reason: 'Customer cancelled before activation',
    });

    expect(refund.status).toBe('COMPLETED');

    const purchase = await db.orm.public.ProviderPurchase
        .where({ id: providerPurchaseId })
        .first();

    const esim = await db.orm.public.ESIM
        .where({ id: esimId })
        .first();

    expect(purchase?.status).toBe('REFUNDED');
    expect(esim?.status).toBe('REVOKED');
    });
});