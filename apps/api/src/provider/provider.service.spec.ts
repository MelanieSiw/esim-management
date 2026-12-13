import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';

import { ProviderService } from './provider.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { db } from '../prisma/db.js';
import { generateWebhookSignature } from './provider-signature.js';

const WEBHOOK_SECRET = 'test-webhook-secret';

type WebhookPayload = {
  code?: string;
  msg?: string;
  timestamp?: string;
  sign?: string;
  data?: {
    eventType?: number;
    businessType?: string;
    idempotencyKey?: string;
    orderInfo?: {
      orderNo?: string;
      channelOrderNo?: string;
      iccid?: string;
      qrCode?: string;
    };
  };
};

function signPayload(payload: Omit<WebhookPayload, 'sign'>): WebhookPayload {
  return {
    ...payload,
    sign: generateWebhookSignature(
      payload as unknown as Record<string, unknown>,
      WEBHOOK_SECRET,
    ),
  };
}

describe('ProviderService', () => {
  let service: ProviderService;

  beforeEach(async () => {
    process.env.PROVIDER_WEBHOOK_SECRET = WEBHOOK_SECRET;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProviderService,
        PrismaService,
      ],
    }).compile();

    service = module.get<ProviderService>(ProviderService);
  });

  afterEach(async () => {
    // Clean all ProviderService test fixtures.
    //
    // These tests use dedicated TEST-* products and scenario-specific
    // channels, so cleanup can safely remove only their data.

    const testProducts =
      await db.orm.public.ProviderProduct.all();

    const testProductCodes = testProducts
      .map((product) => product.productCode)
      .filter((productCode) =>
        productCode.startsWith('TEST-WEBHOOK-') ||
        productCode.startsWith('TEST-DUP-') ||
        productCode.startsWith('TEST-REFUNDED-') ||
        productCode.startsWith('TEST-FAIL-') ||
        productCode.startsWith('TEST-MISSING-'),
      );

    const testChannels =
      await db.orm.public.Channel.all();

    const testChannelIds = testChannels
      .filter((channel) =>
        channel.code.startsWith('WEBHOOK-') ||
        channel.code.startsWith('DUP-') ||
        channel.code.startsWith('REFUNDED-') ||
        channel.code.startsWith('FAIL-') ||
        channel.code.startsWith('MISSING-'),
      )
      .map((channel) => channel.id);

    // WebhookEvent is independent of the order tree,
    // so remove the ProviderService test events separately.
    const webhookEvents =
      await db.orm.public.WebhookEvent.all();

    for (const event of webhookEvents) {
      const isProviderTestEvent =
        event.eventKey.includes('webhook-idempotency-') ||
        event.eventKey.includes('duplicate-webhook-') ||
        event.eventKey.includes('refunded-webhook-') ||
        event.eventKey.includes('failed-webhook-') ||
        event.eventKey.includes('missing-webhook-');

      if (isProviderTestEvent) {
        await db.orm.public.WebhookEvent
          .where({ id: event.id })
          .delete();
      }
    }

    // Delete channel-owned order trees from the leaves upward.
    for (const channelId of testChannelIds) {
      const orders = await db.orm.public.Order
        .where({ channelId })
        .all();

      for (const order of orders) {
        const orderItems = await db.orm.public.OrderItem
          .where({ orderId: order.id })
          .all();

        for (const orderItem of orderItems) {
          const purchases = await db.orm.public.ProviderPurchase
            .where({ orderItemId: orderItem.id })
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
            .where({ id: orderItem.id })
            .delete();
        }

        await db.orm.public.Order
          .where({ id: order.id })
          .delete();
      }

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

    // Remove the test products after their listing variations
    // have been deleted.
    for (const productCode of testProductCodes) {
      await db.orm.public.ProviderProduct
        .where({ productCode })
        .delete();
    }
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('issues the existing eSIM when a successful webhook is received', async () => {
    const product = await db.orm.public.ProviderProduct.create({
      productCode: `TEST-WEBHOOK-${Date.now()}`,
      productName: 'Webhook Test Product',
      productType: 'DATA_PACK',
      countryCodeList: ['MY'],
      netPrice: '10.0000',
      dataLimited: 'YES',
      activeType: 'NOW',
    });

    const channel = await db.orm.public.Channel.create({
      code: `WEBHOOK-${Date.now()}`,
      name: 'Webhook Test Channel',
    });

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `Webhook Test Listing ${Date.now()}`,
      destination: 'MY',
      productType: 'DATA_PACK',
    });

    const variation = await db.orm.public.ListingVariation.create({
      listingId: listing.id,
      productCode: product.productCode,
      sku: `WEBHOOK-SKU-${Date.now()}`,
      displayName: 'Webhook Test Variation',
      basePrice: '40.00',
      sellingPrice: '40.00',
    });

    const order = await db.orm.public.Order.create({
      channelId: channel.id,
      channelOrderId: `WEBHOOK-ORDER-${Date.now()}`,
      currency: 'MYR',
      totalAmount: '40.00',
      status: 'PENDING',
    });

    const orderItem = await db.orm.public.OrderItem.create({
      orderId: order.id,
      listingVariationId: variation.id,
      quantity: 1,
      unitSellingPrice: '40.00',
      providerUnitCost: '10.0000',
      exchangeRate: '4.000000',
      currency: 'MYR',
      providerCurrency: 'USD',
    });

    const idempotencyKey = `webhook-idempotency-${Date.now()}`;
    const providerOrderNo = `PROVIDER-ORDER-${Date.now()}`;
    const iccid = `89860${Date.now()}12345`;

    const purchase = await db.orm.public.ProviderPurchase.create({
      orderItemId: orderItem.id,
      unitIndex: 1,
      idempotencyKey,
      providerOrderNo: providerOrderNo,
      status: 'AWAITING_WEBHOOK',
    });

    await db.orm.public.ESIM.create({
      providerPurchaseId: purchase.id,
      status: 'PENDING',
    });

    const payload = signPayload({
      code: '0000',
      msg: 'success',
      timestamp: new Date().toISOString(),
      data: {
        eventType: 1,
        businessType: 'ORDER',
        idempotencyKey,
        orderInfo: {
          orderNo: providerOrderNo,
          channelOrderNo: order.channelOrderId,
          iccid: iccid,
          qrCode: 'LPA:1$test.activation.code',
        },
      },
    });

    await service.handleWebhook(payload);

    const eventKey = `ESIM_PROVIDER:1:${idempotencyKey}:${providerOrderNo}:0000`;
    const updatedPurchase =
      await db.orm.public.ProviderPurchase.where({
        id: purchase.id,
      }).first();

    const esim =
      await db.orm.public.ESIM.where({
        providerPurchaseId: purchase.id,
      }).first();

    const webhookEvent =
    await db.orm.public.WebhookEvent.where({
      eventKey,
    }).first();

    expect(updatedPurchase?.status).toBe('ISSUED');
    expect(updatedPurchase?.providerOrderNo).toBe(providerOrderNo);
    expect(updatedPurchase?.completedAt).toBeTruthy();

    expect(esim?.status).toBe('ISSUED');
    expect(esim?.iccid).toBe(iccid);
    expect(esim?.qrCode).toBe('LPA:1$test.activation.code');
    expect(esim?.lpaCode).toBe('LPA:1$test.activation.code');

    expect(webhookEvent?.status).toBe('PROCESSED');
    expect(webhookEvent?.processedAt).toBeTruthy();
  });

  it('does not process the same webhook twice', async () => {
    const product = await db.orm.public.ProviderProduct.create({
      productCode: `TEST-DUP-${Date.now()}`,
      productName: 'Duplicate Webhook Product',
      productType: 'DATA_PACK',
      countryCodeList: ['MY'],
      netPrice: '10.0000',
      dataLimited: 'YES',
      activeType: 'NOW',
    });

    const channel = await db.orm.public.Channel.create({
      code: `DUP-${Date.now()}`,
      name: 'Duplicate Webhook Channel',
    });

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `Duplicate Webhook Listing ${Date.now()}`,
      destination: 'MY',
      productType: 'DATA_PACK',
    });

    const variation = await db.orm.public.ListingVariation.create({
      listingId: listing.id,
      productCode: product.productCode,
      sku: `DUP-SKU-${Date.now()}`,
      displayName: 'Duplicate Test Variation',
      basePrice: '40.00',
      sellingPrice: '40.00',
    });

    const order = await db.orm.public.Order.create({
      channelId: channel.id,
      channelOrderId: `DUP-ORDER-${Date.now()}`,
      currency: 'MYR',
      totalAmount: '40.00',
      status: 'PENDING',
    });

    const orderItem = await db.orm.public.OrderItem.create({
      orderId: order.id,
      listingVariationId: variation.id,
      quantity: 1,
      unitSellingPrice: '40.00',
      providerUnitCost: '10.0000',
      exchangeRate: '4.000000',
      currency: 'MYR',
      providerCurrency: 'USD',
    });

    const idempotencyKey = `duplicate-webhook-${Date.now()}`;
    const providerOrderNo = `PROVIDER-DUP-${Date.now()}`;
    const iccid = `89860${Date.now()}67890`;

    const purchase = await db.orm.public.ProviderPurchase.create({
      orderItemId: orderItem.id,
      unitIndex: 1,
      idempotencyKey,
      status: 'AWAITING_WEBHOOK',
    });

    await db.orm.public.ESIM.create({
      providerPurchaseId: purchase.id,
      status: 'PENDING',
    });

    const payload = signPayload({
      code: '0000',
      msg: 'success',
      timestamp: '2026-12-13T10:00:00.000Z',
      data: {
        eventType: 1,
        businessType: 'ORDER',
        idempotencyKey,
        orderInfo: {
          orderNo: providerOrderNo,
          iccid: iccid,
          qrCode: 'LPA:1$duplicate.test',
        },
      },
    });

    await service.handleWebhook(payload);
    await service.handleWebhook(payload);

    const eventKey = `ESIM_PROVIDER:1:${idempotencyKey}:${providerOrderNo}:0000`;

    const purchases = await db.orm.public.ProviderPurchase.where({
      idempotencyKey,
    }).all();

    const esims = await db.orm.public.ESIM.where({
      providerPurchaseId: purchase.id,
    }).all();

    const events = await db.orm.public.WebhookEvent.where({
      eventKey:
        `ESIM_PROVIDER:1:${idempotencyKey}:${providerOrderNo}:0000`,
    }).all();

    expect(purchases).toHaveLength(1);
    expect(esims).toHaveLength(1);
    expect(events).toHaveLength(1);

    expect(esims[0]?.status).toBe('ISSUED');
    expect(esims[0]?.iccid).toBe(iccid);
  });

  it('ignores a successful provider webhook when the purchase was already refunded', async () => {
    const product = await db.orm.public.ProviderProduct.create({
      productCode: `TEST-REFUNDED-${Date.now()}`,
      productName: 'Refunded Webhook Product',
      productType: 'DATA_PACK',
      countryCodeList: ['MY'],
      netPrice: '10.0000',
      dataLimited: 'YES',
      activeType: 'NOW',
    });

    const channel = await db.orm.public.Channel.create({
      code: `REFUNDED-${Date.now()}`,
      name: 'Refunded Webhook Channel',
    });

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `Refunded Webhook Listing ${Date.now()}`,
      destination: 'MY',
      productType: 'DATA_PACK',
    });

    const variation = await db.orm.public.ListingVariation.create({
      listingId: listing.id,
      productCode: product.productCode,
      sku: `REFUNDED-SKU-${Date.now()}`,
      displayName: 'Refunded Test Variation',
      basePrice: '40.00',
      sellingPrice: '40.00',
    });

    const order = await db.orm.public.Order.create({
      channelId: channel.id,
      channelOrderId: `REFUNDED-ORDER-${Date.now()}`,
      currency: 'MYR',
      totalAmount: '40.00',
      status: 'PENDING',
    });

    const orderItem = await db.orm.public.OrderItem.create({
      orderId: order.id,
      listingVariationId: variation.id,
      quantity: 1,
      unitSellingPrice: '40.00',
      providerUnitCost: '10.0000',
      exchangeRate: '4.000000',
      currency: 'MYR',
      providerCurrency: 'USD',
    });

    const idempotencyKey = `refunded-webhook-${Date.now()}`;
    const providerOrderNo = `PROVIDER-REFUNDED-${Date.now()}`;

    const purchase = await db.orm.public.ProviderPurchase.create({
      orderItemId: orderItem.id,
      unitIndex: 1,
      idempotencyKey,
      providerOrderNo,
      status: 'REFUNDED',
    });

    const esim = await db.orm.public.ESIM.create({
      providerPurchaseId: purchase.id,
      status: 'REVOKED',
      revokedAt: new Date(),
    });

    const payload = signPayload({
      code: '0000',
      msg: 'success',
      timestamp: new Date().toISOString(),
      data: {
        eventType: 1,
        businessType: 'ORDER',
        idempotencyKey,
        orderInfo: {
          orderNo: providerOrderNo,
          channelOrderNo: order.channelOrderId,
          iccid: `89860${Date.now()}99999`,
          qrCode: 'LPA:1$should.not.be.delivered',
        },
      },
    });

    await service.handleWebhook(payload);

    const eventKey =
      `ESIM_PROVIDER:1:${idempotencyKey}:${providerOrderNo}:0000`;

    const updatedPurchase =
      await db.orm.public.ProviderPurchase.where({
        id: purchase.id,
      }).first();

    const updatedEsim =
      await db.orm.public.ESIM.where({
        id: esim.id,
      }).first();

    const webhookEvent =
      await db.orm.public.WebhookEvent.where({
        eventKey,
      }).first();

    expect(updatedPurchase?.status).toBe('REFUNDED');

    expect(updatedEsim?.status).toBe('REVOKED');
    expect(updatedEsim?.iccid).toBeNull();
    expect(updatedEsim?.qrCode).toBeNull();
    expect(updatedEsim?.lpaCode).toBeNull();

    expect(webhookEvent?.status).toBe('IGNORED');
    expect(webhookEvent?.processedAt).toBeTruthy();
  });

  it('marks the purchase as failed when the provider reports an error', async () => {
    const product = await db.orm.public.ProviderProduct.create({
      productCode: `TEST-FAIL-${Date.now()}`,
      productName: 'Failed Webhook Product',
      productType: 'DATA_PACK',
      countryCodeList: ['MY'],
      netPrice: '10.0000',
      dataLimited: 'YES',
      activeType: 'NOW',
    });

    const channel = await db.orm.public.Channel.create({
      code: `FAIL-${Date.now()}`,
      name: 'Failed Webhook Channel'
    });

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `Failed Webhook Listing ${Date.now()}`,
      destination: 'MY',
      productType: 'DATA_PACK',
    });

    const variation = await db.orm.public.ListingVariation.create({
      listingId: listing.id,
      productCode: product.productCode,
      sku: `FAIL-SKU-${Date.now()}`,
      displayName: 'Failed Test Variation',
      basePrice: '40.00',
      sellingPrice: '40.00',
    });

    const order = await db.orm.public.Order.create({
      channelId: channel.id,
      channelOrderId: `FAIL-ORDER-${Date.now()}`,
      currency: 'MYR',
      totalAmount: '40.00',
      status: 'PENDING',
    });

    const orderItem = await db.orm.public.OrderItem.create({
      orderId: order.id,
      listingVariationId: variation.id,
      quantity: 1,
      unitSellingPrice: '40.00',
      providerUnitCost: '10.0000',
      exchangeRate: '4.000000',
      currency: 'MYR',
      providerCurrency: 'USD',
    });

    const idempotencyKey = `failed-webhook-${Date.now()}`;

    const purchase = await db.orm.public.ProviderPurchase.create({
      orderItemId: orderItem.id,
      unitIndex: 1,
      idempotencyKey,
      status: 'AWAITING_WEBHOOK',
    });

    await db.orm.public.ESIM.create({
      providerPurchaseId: purchase.id,
      status: 'PENDING',
    });

    const payload = signPayload({
      code: '1001',
      msg: 'Provider rejected order',
      timestamp: new Date().toISOString(),
      data: {
        eventType: 1,
        idempotencyKey,
      },
    });

    await service.handleWebhook(payload);

    const updatedPurchase =
      await db.orm.public.ProviderPurchase.where({
        id: purchase.id,
      }).first();

    expect(updatedPurchase?.status).toBe('FAILED');
    expect(updatedPurchase?.failureCode).toBe('1001');
    expect(updatedPurchase?.failureMessage).toBe(
      'Provider rejected order',
    );
  });

  it('rejects a webhook with an invalid signature', async () => {
    const payload = {
      code: '0000',
      msg: 'success',
      timestamp: new Date().toISOString(),
      sign: 'invalid-signature',
      data: {
        eventType: 1,
        idempotencyKey: 'invalid-signature-test',
        orderInfo: {
          orderNo: 'PROVIDER-INVALID-001',
          iccid: '8986001234567890000',
          qrCode: 'LPA:1$invalid.test',
        },
      },
    };

    await expect(
      service.handleWebhook(payload),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('does not issue an eSIM when a successful webhook is missing eSIM data', async () => {
    const product = await db.orm.public.ProviderProduct.create({
      productCode: `TEST-MISSING-${Date.now()}`,
      productName: 'Missing Data Product',
      productType: 'DATA_PACK',
      countryCodeList: ['MY'],
      netPrice: '10.0000',
      dataLimited: 'YES',
      activeType: 'NOW',
    });

    const channel = await db.orm.public.Channel.create({
      code: `MISSING-${Date.now()}`,
      name: 'Missing Data Channel',
    });

    const listing = await db.orm.public.Listing.create({
      channelId: channel.id,
      title: `Missing Data Listing ${Date.now()}`,
      destination: 'MY',
      productType: 'DATA_PACK',
    });

    const variation = await db.orm.public.ListingVariation.create({
      listingId: listing.id,
      productCode: product.productCode,
      sku: `MISSING-SKU-${Date.now()}`,
      displayName: 'Missing Data Variation',
      basePrice: '40.00',
      sellingPrice: '40.00',
    });

    const order = await db.orm.public.Order.create({
      channelId: channel.id,
      channelOrderId: `MISSING-ORDER-${Date.now()}`,
      currency: 'MYR',
      totalAmount: '40.00',
      status: 'PENDING',
    });

    const orderItem = await db.orm.public.OrderItem.create({
      orderId: order.id,
      listingVariationId: variation.id,
      quantity: 1,
      unitSellingPrice: '40.00',
      providerUnitCost: '10.0000',
      exchangeRate: '4.000000',
      currency: 'MYR',
      providerCurrency: 'USD',
    });

    const idempotencyKey = `missing-webhook-${Date.now()}`;

    const purchase = await db.orm.public.ProviderPurchase.create({
      orderItemId: orderItem.id,
      unitIndex: 1,
      idempotencyKey,
      status: 'AWAITING_WEBHOOK',
    });

    await db.orm.public.ESIM.create({
      providerPurchaseId: purchase.id,
      status: 'PENDING',
    });

    const payload = signPayload({
      code: '0000',
      msg: 'success',
      timestamp: new Date().toISOString(),
      data: {
        eventType: 1,
        idempotencyKey,
        orderInfo: {
          orderNo: 'PROVIDER-MISSING-001',
        },
      },
    });

    await service.handleWebhook(payload);

    const updatedPurchase =
      await db.orm.public.ProviderPurchase.where({
        id: purchase.id,
      }).first();

    const esim =
      await db.orm.public.ESIM.where({
        providerPurchaseId: purchase.id,
      }).first();

    expect(updatedPurchase?.status).toBe('AWAITING_WEBHOOK');
    expect(esim?.status).toBe('PENDING');
  });
});