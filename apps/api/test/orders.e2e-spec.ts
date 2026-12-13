import { ValidationPipe } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  ProviderService,
  type CreateProviderOrderResult,
} from '../src/provider/provider.service.js';

describe('Orders (e2e)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;

  const providerCreateOrder = vi.fn<
    (
      input: Parameters<ProviderService['createOrder']>[0],
    ) => Promise<CreateProviderOrderResult>
  >();

  beforeAll(async () => {
    providerCreateOrder.mockImplementation(async (input) => ({
      providerOrderNo: `PV-${input.idempotencyKey}`,
    }));

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ProviderService)
      .useValue({
        createOrder: providerCreateOrder,
      })
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    prisma = app.get(PrismaService);

    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  async function createOrderFixture() {
    const suffix = randomUUID();

    const channel = await prisma.client.orm.public.Channel.create({
      code: `E2E-${suffix}`.toUpperCase(),
      name: 'E2E Orders Channel',
    });

    const productCode = `E2E-PRODUCT-${suffix}`;

    await prisma.client.orm.public.ProviderProduct.create({
      productCode,
      productName: 'E2E Test Product',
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

    const listing = await prisma.client.orm.public.Listing.create({
      channelId: channel.id,
      title: `E2E Listing ${suffix}`,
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

    const variation = await prisma.client.orm.public.ListingVariation.create({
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

    return {
      channel,
      productCode,
      variation,
    };
  }

  it('creates an order and one provider purchase per quantity', async () => {
    const { channel, variation } = await createOrderFixture();

    const channelOrderId = `ORDER-${randomUUID()}`;

    const response = await app.inject({
      method: 'POST',
      url: '/orders',
      payload: {
        channel: channel.code,
        channelOrderId,
        buyerEmail: 'buyer@example.com',
        items: [
          {
            listingVariationId: variation.id,
            quantity: 2,
          },
        ],
      },
    });

    expect(response.statusCode).toBe(201);
    const order = response.json();
    expect(order.channelOrderId).toBe(channelOrderId);
    expect(order.currency).toBe('MYR');
    expect(order.totalAmount).toBe('40.00');

    const createdOrder = await prisma.client.orm.public.Order.where({
      id: order.id,
    }).first();

    expect(createdOrder).toBeTruthy();

    const orderItems = await prisma.client.orm.public.OrderItem.where({
      orderId: order.id,
    }).all();

    expect(orderItems).toHaveLength(1);
    expect(orderItems[0]?.quantity).toBe(2);

    const purchases = await prisma.client.orm.public.ProviderPurchase
      .where({
        orderItemId: orderItems[0]!.id,
      })
      .all();

    expect(purchases).toHaveLength(2);

    expect(
      purchases.map((purchase) => purchase.unitIndex).sort(),
    ).toEqual([1, 2]);

    expect(
      new Set(purchases.map((purchase) => purchase.idempotencyKey)).size,
    ).toBe(2);

    expect(providerCreateOrder).toHaveBeenCalledTimes(2);
  });

  it('rejects an invalid order payload', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/orders',
      payload: {
        channel: '',
        channelOrderId: '',
        items: [],
      },
    });

    expect(response.statusCode).toBe(400);
  });
});