import { randomUUID } from 'node:crypto';
import { db } from '../src/prisma/db.js';
import { generateWebhookSignature } from '../src/provider/provider-signature.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Provider Webhook (e2e)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );

    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  async function createProviderPurchaseFixture() {
    const suffix = randomUUID();

    const channel = await db.orm.public.Channel.create({
      code: `TEST-${suffix}`,
      name: 'E2E Test Channel',
    });

    const productCode = `TEST-${suffix}`;

    await db.orm.public.ProviderProduct.create({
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

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `E2E Test Listing ${suffix}`,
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

    const order = await db.orm.public.Order.create({
      channelId: channel.id,
      channelOrderId: `E2E-${suffix}`,
      status: 'PROCESSING',
      currency: 'MYR',
      totalAmount: '20.00',
    });

    const orderItem = await db.orm.public.OrderItem.create({
      orderId: order.id,
      listingVariationId: variation.id,
      quantity: 1,
      unitSellingPrice: '20.00',
      providerUnitCost: '2.0000',
      exchangeRate: '4.000000',
      currency: 'MYR',
      providerCurrency: 'USD',
    });

    const idempotencyKey = randomUUID();

    const purchase = await db.orm.public.ProviderPurchase.create({
      orderItemId: orderItem.id,
      unitIndex: 1,
      idempotencyKey,
      status: 'AWAITING_WEBHOOK',
      attempts: 1,
    });

    await db.orm.public.ESIM.create({
      providerPurchaseId: purchase.id,
      status: 'PENDING',
    });

    return {
      purchase,
      idempotencyKey,
    };
  }

  it('rejects a webhook with an invalid signature', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/provider/webhook',
      payload: {
        code: '0000',
        msg: 'success',
        timestamp: '2025-11-10T14:26:05Z',
        sign: 'invalid-signature',
        data: {
          eventType: 1,
          businessType: 'ESIM',
          idempotencyKey: '550e8400-e29b-41d4-a716-446655440000',
          orderInfo: {
            orderNo: 'PV20251110111104020001',
            channelOrderNo: 'SHP-240601ABC-1',
            iccid: '8997250230000111194',
            qrCode:
              'LPA:1$rsp.provider.example$7ADBC7BBD32B47438D0BB3F411111DB6',
          },
        },
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it('processes a valid provider webhook and issues the eSIM', async () => {
    const { purchase, idempotencyKey } = await createProviderPurchaseFixture();

    const payload = {
      code: '0000',
      msg: 'success',
      timestamp: new Date().toISOString(),
      data: {
        eventType: 1,
        businessType: 'ESIM',
        idempotencyKey,
        orderInfo: {
          orderNo: `PV-${randomUUID()}`,
          channelOrderNo: `E2E-${randomUUID()}`,
          iccid: `899725023${Date.now()}`,
          qrCode: 'LPA:1$rsp.provider.example$TEST-E2E-QR-CODE',
        },
      },
    };

    const secret = process.env.PROVIDER_WEBHOOK_SECRET!;

    const sign = generateWebhookSignature(payload, secret);

    const response = await app.inject({
      method: 'POST',
      url: '/provider/webhook',
      payload: {
        ...payload,
        sign,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      code: '0000',
      msg: 'success',
    });

    const updatedPurchase = await db.orm.public.ProviderPurchase.where({
      id: purchase.id,
    }).first();

    expect(updatedPurchase?.status).toBe('ISSUED');
    expect(updatedPurchase?.providerOrderNo).toBe(
      payload.data.orderInfo.orderNo,
    );

    const esim = await db.orm.public.ESIM.where({
      providerPurchaseId: purchase.id,
    }).first();

    expect(esim?.status).toBe('ISSUED');
    expect(esim?.iccid).toBe(payload.data.orderInfo.iccid);
    expect(esim?.qrCode).toBe(payload.data.orderInfo.qrCode);

    const event = await db.orm.public.WebhookEvent.where({
      eventKey: `provider:1:${idempotencyKey}:0000`,
    }).first();

    expect(event?.status).toBe('PROCESSED');
    expect(event?.processedAt).toBeTruthy();
  });

  it('treats a duplicate provider webhook as already processed', async () => {
    const { purchase, idempotencyKey } = await createProviderPurchaseFixture();

    const orderNo = `PV-${randomUUID()}`;
    const iccid = `899725023${Date.now()}`;

    const payload = {
      code: '0000',
      msg: 'success',
      timestamp: new Date().toISOString(),
      data: {
        eventType: 1,
        businessType: 'ESIM',
        idempotencyKey,
        orderInfo: {
          orderNo,
          channelOrderNo: `E2E-${randomUUID()}`,
          iccid,
          qrCode: 'LPA:1$rsp.provider.example$DUPLICATE-E2E-QR',
        },
      },
    };

    const secret = process.env.PROVIDER_WEBHOOK_SECRET!;
    const sign = generateWebhookSignature(payload, secret);

    const firstResponse = await app.inject({
      method: 'POST',
      url: '/provider/webhook',
      payload: {
        ...payload,
        sign,
      },
    });

    expect(firstResponse.statusCode).toBe(200);

    const secondResponse = await app.inject({
      method: 'POST',
      url: '/provider/webhook',
      payload: {
        ...payload,
        sign,
      },
    });

    expect(secondResponse.statusCode).toBe(200);
    expect(secondResponse.json()).toEqual({
      code: '0000',
      msg: 'success',
    });

    const events = await db.orm.public.WebhookEvent.where({
      eventKey: `provider:1:${idempotencyKey}:0000`,
    }).all();

    expect(events).toHaveLength(1);

    const updatedPurchase = await db.orm.public.ProviderPurchase.where({
      id: purchase.id,
    }).first();

    expect(updatedPurchase?.status).toBe('ISSUED');
    expect(updatedPurchase?.providerOrderNo).toBe(orderNo);

    const esim = await db.orm.public.ESIM.where({
      providerPurchaseId: purchase.id,
    }).first();

    expect(esim?.status).toBe('ISSUED');
    expect(esim?.iccid).toBe(iccid);
  });
});
