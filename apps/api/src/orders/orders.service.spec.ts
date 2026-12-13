import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProviderService } from '../provider/provider.service.js';
import { db } from '../prisma/db.js';
import { randomUUID } from 'node:crypto';
import { ReportingService } from "../reporting/reporting.service.js";

type ProviderCreateOrderInput = {
  productCode: string;
  channelOrderNo: string;
  idempotencyKey: string;
  email?: string;
};

describe('OrdersService', () => {
  let service: OrdersService;
  let createdOrderIds: string[] = [];
  let createdChannelIds: string[] = [];
  let createdProductCodes: string[] = [];

  const providerMock = {
    createOrder: jest.fn<
      (input: ProviderCreateOrderInput) => Promise<{ providerOrderNo: string }>
    >(),
  };

  beforeEach(async () => {
    createdOrderIds = [];
    createdChannelIds = [];
    createdProductCodes = [];

    providerMock.createOrder.mockClear();

    providerMock.createOrder.mockResolvedValue({
      providerOrderNo: `PV-${randomUUID()}`,
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        PrismaService,
        {
          provide: ProviderService,
          useValue: providerMock,
        },
        {
          provide: ReportingService,
          useValue: {
            getOrderProfit: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  afterEach(async () => {
    // Delete child records first to satisfy foreign-key constraints.
    for (const orderId of createdOrderIds) {
      const orderItems = await db.orm.public.OrderItem
        .where({ orderId })
        .all();

      for (const item of orderItems) {
        const purchases = await db.orm.public.ProviderPurchase
          .where({ orderItemId: item.id })
          .all();

        for (const purchase of purchases) {
          await db.orm.public.ESIM
            .where({ providerPurchaseId: purchase.id })
            .delete();

          await db.orm.public.ProviderPurchase
            .where({ id: purchase.id })
            .delete();
        }

        await db.orm.public.OrderItem
          .where({ id: item.id })
          .delete();
      }

      await db.orm.public.Order
        .where({ id: orderId })
        .delete();
    }

    for (const channelId of createdChannelIds) {
      const listings = await db.orm.public.Listing
        .where({ channelId })
        .all();

      for (const listing of listings) {
        await db.orm.public.ListingVariation
          .where({ listingId: listing.id })
          .delete();

        await db.orm.public.Listing
          .where({ id: listing.id })
          .delete();
      }

      await db.orm.public.Channel
        .where({ id: channelId })
        .delete();
    }

    for (const productCode of createdProductCodes) {
      await db.orm.public.ProviderProduct
        .where({ productCode })
        .delete();
    }
  });

  it('creates one provider purchase per ordered eSIM unit', async () => {
    const suffix = randomUUID();

    const channel = await db.orm.public.Channel.create({
      code: `TEST-${suffix}`.toUpperCase(),
      name: 'Order Quantity Test Channel',
    });

    createdChannelIds.push(channel.id);

    const productCode = `TEST-${suffix}`;

    await db.orm.public.ProviderProduct.create({
      productCode,
      productName: 'Quantity Test Product',
      productType: 'DATA_PACK',
      countryCodeList: ['MY'],
      mccList: [],
      netPrice: '2.0000',
      periodType: 1,
      usagePeriod: 7,
      validityPeriod: 60,
      dataLimited: 'LIMITED',
      dataTotal: '10',
      dataUnit: 'GB',
      activeType: 'AUTO_ACTIVATE',
      ruleDesc: null,
      cardType: 'ESIM',
      lastModifiedTime: new Date(),
    });

    createdProductCodes.push(productCode);

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `Quantity Test Listing ${suffix}`,
      destination: 'Malaysia',
      productType: 'DATA_PACK',
      tier1Name: 'Data',
      tier2Name: 'Duration',
      skuCount: 1,
      variationTierCount: 2,
      lowestPrice: '20.00',
      highestPrice: '20.00',
      priceRatio: '1.0000',
      status: 'ACTIVE',
    });

    const variation = await db.orm.public.ListingVariation.create({
      listingId: listing.id,
      productCode,
      sku: `SKU-${suffix}`,
      displayName: '10GB / 7 Days',
      basePrice: '8.00',
      sellingPrice: '20.00',
      variationTier1: '10GB',
      variationTier2: '7 Days',
      isActive: true,
    });

    const order = await service.create({
      channel: channel.code,
      channelOrderId: `ORDER-${suffix}`,
      buyerEmail: 'test@example.com',
      items: [
        {
          listingVariationId: variation.id,
          quantity: 3,
        },
      ],
    });

    createdOrderIds.push(order.id);

    expect(order.channelOrderId).toBe(`ORDER-${suffix}`);
    expect(order.totalAmount).toBe('60.00');

    const orderItems = await db.orm.public.OrderItem
      .where({ orderId: order.id })
      .all();

    expect(orderItems).toHaveLength(1);
    expect(orderItems[0].quantity).toBe(3);
    expect(orderItems[0].exchangeRate).toBe('4.000000');

    const purchases = await db.orm.public.ProviderPurchase
      .where({ orderItemId: orderItems[0].id })
      .all();

    expect(purchases).toHaveLength(3);

    expect(
      purchases.map((purchase) => purchase.unitIndex).sort(),
    ).toEqual([1, 2, 3]);

    const idempotencyKeys = purchases.map(
      (purchase) => purchase.idempotencyKey,
    );

    expect(new Set(idempotencyKeys).size).toBe(3);

    const esims = await Promise.all(
      purchases.map((purchase) =>
        db.orm.public.ESIM
          .where({ providerPurchaseId: purchase.id })
          .first(),
      ),
    );

    expect(esims).toHaveLength(3);
    expect(esims.every((esim) => esim?.status === 'PENDING')).toBe(true);

    expect(providerMock.createOrder).toHaveBeenCalledTimes(3);

    const submittedKeys = providerMock.createOrder.mock.calls.map(
      (call) => call[0].idempotencyKey,
    );

    expect(new Set(submittedKeys).size).toBe(3);
    expect(new Set(submittedKeys)).toEqual(new Set(idempotencyKeys));
  });

  it('returns the existing order when the same channel order is submitted twice', async () => {
    const suffix = randomUUID();

    const channel = await db.orm.public.Channel.create({
      code: `TEST-${suffix}`.toUpperCase(),
      name: 'Order Idempotency Test Channel',
    });

    createdChannelIds.push(channel.id);

    const productCode = `TEST-${suffix}`;

    await db.orm.public.ProviderProduct.create({
      productCode,
      productName: 'Idempotency Test Product',
      productType: 'DATA_PACK',
      countryCodeList: ['MY'],
      mccList: [],
      netPrice: '2.0000',
      periodType: 1,
      usagePeriod: 7,
      validityPeriod: 60,
      dataLimited: 'LIMITED',
      dataTotal: '10',
      dataUnit: 'GB',
      activeType: 'AUTO_ACTIVATE',
      ruleDesc: null,
      cardType: 'ESIM',
      lastModifiedTime: new Date(),
    });

    createdProductCodes.push(productCode);

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `Idempotency Test Listing ${suffix}`,
      destination: 'Malaysia',
      productType: 'DATA_PACK',
      tier1Name: 'Data',
      tier2Name: 'Duration',
      skuCount: 1,
      variationTierCount: 2,
      lowestPrice: '20.00',
      highestPrice: '20.00',
      priceRatio: '1.0000',
      status: 'ACTIVE',
    });

    const variation = await db.orm.public.ListingVariation.create({
      listingId: listing.id,
      productCode,
      sku: `SKU-${suffix}`,
      displayName: '10GB / 7 Days',
      basePrice: '8.00',
      sellingPrice: '20.00',
      variationTier1: '10GB',
      variationTier2: '7 Days',
      isActive: true,
    });

    const orderRequest = {
      channel: channel.code,
      channelOrderId: `ORDER-${suffix}`,
      buyerEmail: 'test@example.com',
      items: [
        {
          listingVariationId: variation.id,
          quantity: 1,
        },
      ],
    };

    const firstOrder = await service.create(orderRequest);

    createdOrderIds.push(firstOrder.id);

    const firstPurchases = await db.orm.public.ProviderPurchase
      .where({
        orderItemId: (
          await db.orm.public.OrderItem
            .where({ orderId: firstOrder.id })
            .first()
        )!.id,
      })
      .all();

    expect(firstPurchases).toHaveLength(1);
    expect(providerMock.createOrder).toHaveBeenCalledTimes(1);

    const secondOrder = await service.create(orderRequest);

    expect(secondOrder.id).toBe(firstOrder.id);
    expect(secondOrder.channelOrderId).toBe(firstOrder.channelOrderId);

    const orders = await db.orm.public.Order
      .where({
        channelId: channel.id,
        channelOrderId: orderRequest.channelOrderId,
      })
      .all();

    expect(orders).toHaveLength(1);

    const orderItems = await db.orm.public.OrderItem
      .where({ orderId: firstOrder.id })
      .all();

    expect(orderItems).toHaveLength(1);

    const purchases = await db.orm.public.ProviderPurchase
      .where({ orderItemId: orderItems[0].id })
      .all();

    expect(purchases).toHaveLength(1);

    expect(providerMock.createOrder).toHaveBeenCalledTimes(1);
  });

  it('does not return a revoked eSIM', async () => {
    const suffix = randomUUID();

    const channel = await db.orm.public.Channel.create({
      code: `TEST-${suffix}`.toUpperCase(),
      name: 'eSIM Retrieval Test Channel',
    });

    createdChannelIds.push(channel.id);

    const productCode = `TEST-${suffix}`;

    await db.orm.public.ProviderProduct.create({
      productCode,
      productName: 'eSIM Retrieval Test Product',
      productType: 'DATA_PACK',
      countryCodeList: ['MY'],
      mccList: [],
      netPrice: '2.0000',
      periodType: 1,
      usagePeriod: 7,
      validityPeriod: 60,
      dataLimited: 'LIMITED',
      dataTotal: '10',
      dataUnit: 'GB',
      activeType: 'AUTO_ACTIVATE',
      ruleDesc: null,
      cardType: 'ESIM',
      lastModifiedTime: new Date(),
    });

    createdProductCodes.push(productCode);

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `eSIM Retrieval Test Listing ${suffix}`,
      destination: 'Malaysia',
      productType: 'DATA_PACK',
      tier1Name: 'Data',
      tier2Name: 'Duration',
      skuCount: 1,
      variationTierCount: 2,
      lowestPrice: '20.00',
      highestPrice: '20.00',
      priceRatio: '1.0000',
      status: 'ACTIVE',
    });

    const variation = await db.orm.public.ListingVariation.create({
      listingId: listing.id,
      productCode,
      sku: `SKU-${suffix}`,
      displayName: '10GB / 7 Days',
      basePrice: '8.00',
      sellingPrice: '20.00',
      variationTier1: '10GB',
      variationTier2: '7 Days',
      isActive: true,
    });

    const order = await service.create({
      channel: channel.code,
      channelOrderId: `ORDER-${suffix}`,
      buyerEmail: 'test@example.com',
      items: [
        {
          listingVariationId: variation.id,
          quantity: 1,
        },
      ],
    });

    createdOrderIds.push(order.id);

    const orderItem = await db.orm.public.OrderItem
      .where({ orderId: order.id })
      .first();

    expect(orderItem).toBeDefined();

    const purchase = await db.orm.public.ProviderPurchase
      .where({ orderItemId: orderItem!.id })
      .first();

    expect(purchase).toBeDefined();

    await db.orm.public.ProviderPurchase.where({
      id: purchase!.id,
    }).update({
      status: 'REFUNDED',
    });

    await db.orm.public.ESIM.where({
      providerPurchaseId: purchase!.id,
    }).update({
      status: 'REVOKED',
      revokedAt: new Date(),
    });

    const esims = await service.getEsims(order.id);

    expect(esims).toEqual([]);
  });

  it('returns an issued eSIM with QR and LPA data', async () => {
    const suffix = randomUUID();

    const channel = await db.orm.public.Channel.create({
      code: `TEST-${suffix}`.toUpperCase(),
      name: 'Issued eSIM Retrieval Test Channel',
    });

    createdChannelIds.push(channel.id);

    const productCode = `TEST-${suffix}`;

    await db.orm.public.ProviderProduct.create({
      productCode,
      productName: 'Issued eSIM Retrieval Test Product',
      productType: 'DATA_PACK',
      countryCodeList: ['MY'],
      mccList: [],
      netPrice: '2.0000',
      periodType: 1,
      usagePeriod: 7,
      validityPeriod: 60,
      dataLimited: 'LIMITED',
      dataTotal: '10',
      dataUnit: 'GB',
      activeType: 'AUTO_ACTIVATE',
      ruleDesc: null,
      cardType: 'ESIM',
      lastModifiedTime: new Date(),
    });

    createdProductCodes.push(productCode);

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `Issued eSIM Retrieval Test Listing ${suffix}`,
      destination: 'Malaysia',
      productType: 'DATA_PACK',
      tier1Name: 'Data',
      tier2Name: 'Duration',
      skuCount: 1,
      variationTierCount: 2,
      lowestPrice: '20.00',
      highestPrice: '20.00',
      priceRatio: '1.0000',
      status: 'ACTIVE',
    });

    const variation = await db.orm.public.ListingVariation.create({
      listingId: listing.id,
      productCode,
      sku: `SKU-${suffix}`,
      displayName: '10GB / 7 Days',
      basePrice: '8.00',
      sellingPrice: '20.00',
      variationTier1: '10GB',
      variationTier2: '7 Days',
      isActive: true,
    });

    const order = await service.create({
      channel: channel.code,
      channelOrderId: `ORDER-${suffix}`,
      buyerEmail: 'test@example.com',
      items: [
        {
          listingVariationId: variation.id,
          quantity: 1,
        },
      ],
    });

    createdOrderIds.push(order.id);

    const orderItem = await db.orm.public.OrderItem
      .where({ orderId: order.id })
      .first();

    expect(orderItem).toBeDefined();

    const purchase = await db.orm.public.ProviderPurchase
      .where({ orderItemId: orderItem!.id })
      .first();

    expect(purchase).toBeDefined();

    await db.orm.public.ProviderPurchase.where({
      id: purchase!.id,
    }).update({
      status: 'ISSUED',
    });

    const iccid = `898821234567${suffix.replaceAll('-', '').slice(0, 8)}`;

    await db.orm.public.ESIM.where({
      providerPurchaseId: purchase!.id,
    }).update({
      status: 'ISSUED',
      iccid,
      qrCode: 'LPA:1$test.activation.server$ABC123',
      lpaCode: 'LPA:1$test.activation.server$ABC123',
    });

    const esims = await service.getEsims(order.id);

    expect(esims).toHaveLength(1);
    expect(esims[0]).toEqual({
      id: expect.any(String),
      iccid,
      qrCode: 'LPA:1$test.activation.server$ABC123',
      lpaCode: 'LPA:1$test.activation.server$ABC123',
    });
  });
});