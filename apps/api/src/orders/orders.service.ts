import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ProviderService } from '../provider/provider.service.js';
import { randomUUID } from 'node:crypto';
import { DEFAULT_PRICING } from '../listings/pricing.js';
import { db } from '../prisma/db.js';
import { ReportingService } from '../reporting/reporting.service.js';

type ValidatedOrderItem = {
  dto: CreateOrderDto['items'][number];
  variation: {
    id: string;
    productCode: string;
    sellingPrice: string;
    priceOverride: string | null;
    basePrice: string;
    isActive: boolean;
    product: {
      netPrice: string;
    };
  };
  effectivePrice: string;
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: ProviderService,
    private readonly reporting: ReportingService,
  ) {}

  async create(dto: CreateOrderDto) {
    const db = this.prisma.client;

    const channelCode = dto.channel.trim().toUpperCase();

    const channel = await db.orm.public.Channel.where({
      code: channelCode,
    }).first();

    if (!channel) {
      throw new BadRequestException(`Unsupported channel: ${channelCode}`);
    }

    /*
     * Order-level idempotency.
     *
     * If the marketplace/provider sends the same order again,
     * return the existing order instead of creating another one.
     */
    const existingOrder = await db.orm.public.Order.where({
      channelId: channel.id,
      channelOrderId: dto.channelOrderId,
    }).first();

    if (existingOrder) {
      return existingOrder;
    }

    /*
     * Prevent the same variation from appearing twice in one order.
     *
     * Eg:
     * [
     *   { listingVariationId: "ABC", quantity: 1 },
     *   { listingVariationId: "ABC", quantity: 2 }
     * ]
     *
     * We reject this rather than silently changing the quantity.
     */
    const variationIds = dto.items.map((item) => item.listingVariationId);

    if (new Set(variationIds).size !== variationIds.length) {
      throw new BadRequestException(
        'The same listing variation cannot appear more than once in an order.',
      );
    }

    const validatedItems: ValidatedOrderItem[] = [];

    for (const item of dto.items) {
      const variation = await db.orm.public.ListingVariation.where({
        id: item.listingVariationId,
      })
        .include('product')
        .first();

      if (!variation) {
        throw new NotFoundException(
          `Listing variation not found: ${item.listingVariationId}`,
        );
      }

      if (!variation.isActive) {
        throw new BadRequestException(
          `Listing variation is inactive: ${item.listingVariationId}`,
        );
      }

      const effectivePrice = variation.priceOverride ?? variation.sellingPrice;

      validatedItems.push({
        dto: item,
        variation,
        effectivePrice,
      });
    }

    /*
     * Selling prices are stored to 2 decimal places.
     * Convert to cents before adding them so we don't use
     * floating-point arithmetic for money.
     */
    const totalCents = validatedItems.reduce(
      (total, item) =>
        total +
        Math.round(Number(item.effectivePrice) * 100) * item.dto.quantity,
      0,
    );

    const totalAmount = (totalCents / 100).toFixed(2);

    /*
     * Everything below must succeed together:
     *
     * Order
     *   -> OrderItems
     *      -> ProviderPurchases
     *         -> ESIM placeholders
     *
     * The provider API is intentionally NOT called here.
     * External API calls happen after this transaction commits.
     */
    const result = await db.transaction(async (tx) => {
      const createdOrder = await tx.orm.public.Order.create({
        channelId: channel.id,
        channelOrderId: dto.channelOrderId,
        buyerEmail: dto.buyerEmail,
        currency: 'MYR',
        totalAmount,
        status: 'PENDING',
      });

      const purchasesToSubmit: Array<{
        providerPurchaseId: string;
        productCode: string;
        idempotencyKey: string;
      }> = [];

      for (const item of validatedItems) {
        const orderItem = await tx.orm.public.OrderItem.create({
          orderId: createdOrder.id,
          listingVariationId: item.variation.id,
          quantity: item.dto.quantity,
          unitSellingPrice: item.effectivePrice,
          providerUnitCost: item.variation.product.netPrice,
          exchangeRate: DEFAULT_PRICING.usdToMyr.toFixed(6),
          currency: 'MYR',
          providerCurrency: 'USD',
        });

        for (let unitIndex = 1; unitIndex <= item.dto.quantity; unitIndex++) {
          const idempotencyKey = randomUUID();

          const providerPurchase = await tx.orm.public.ProviderPurchase.create({
            orderItemId: orderItem.id,
            unitIndex,
            idempotencyKey,
            status: 'PENDING',
          });

          await tx.orm.public.ESIM.create({
            providerPurchaseId: providerPurchase.id,
            status: 'PENDING',
          });

          purchasesToSubmit.push({
            providerPurchaseId: providerPurchase.id,
            productCode: item.variation.productCode,
            idempotencyKey,
          });
        }
      }

      return {
        order: createdOrder,
        purchases: purchasesToSubmit,
      };
    });

    /*
     * The database transaction is now committed.
     *
     * Only after commit do we talk to the external provider.
     */
    for (const purchase of result.purchases) {
      await this.submitProviderPurchase({
        orderId: result.order.id,
        channelOrderNo: dto.channelOrderId,
        buyerEmail: dto.buyerEmail,
        ...purchase,
      });
    }

    return result.order;
  }

  async list(channel?: string) {
    const orders = await db.orm.public.Order.all();
    const channels = await db.orm.public.Channel.all();

    const channelMap = new Map(
      channels.map((item) => [item.id, item]),
    );

    const normalizedChannel = channel
      ? channel.trim().toUpperCase()
      : undefined;

    const filteredOrders = normalizedChannel
      ? orders.filter((order) => {
          const orderChannel =
            channelMap.get(order.channelId);

          return (
            orderChannel?.code.toUpperCase() ===
            normalizedChannel
          );
        })
      : orders;

    const result = await Promise.all(
      filteredOrders.map(async (order) => {
        const orderChannel =
          channelMap.get(order.channelId);

        const orderItems =
          await db.orm.public.OrderItem
            .where({
              orderId: order.id,
            })
            .all();

        const purchases = [];

        for (const item of orderItems) {
          const itemPurchases =
            await db.orm.public.ProviderPurchase
              .where({
                orderItemId: item.id,
              })
              .all();

          purchases.push(...itemPurchases);
        }

        const quantity = orderItems.reduce(
          (total, item) =>
            total + Number(item.quantity),
          0,
        );

        let providerStatus = 'PENDING';

        if (
          purchases.some(
            (purchase) =>
              purchase.status === 'FAILED',
          )
        ) {
          providerStatus = 'FAILED';
        } else if (
          purchases.length > 0 &&
          purchases.every(
            (purchase) =>
              purchase.status === 'ISSUED' ||
              purchase.status === 'REFUNDED',
          )
        ) {
          providerStatus = 'ISSUED';
        } else if (
          purchases.some(
            (purchase) =>
              purchase.status ===
                'PROCESSING' ||
              purchase.status ===
                'AWAITING_WEBHOOK',
          )
        ) {
          providerStatus = 'PROCESSING';
        }

        const profitReport =
          await this.reporting.getOrderProfit(
            order.id,
          );

        return {
          id: order.id,
          channel: orderChannel?.code ?? 'UNKNOWN',
          channelName:
            orderChannel?.name ?? 'Unknown channel',
          channelOrderId: order.channelOrderId,
          currency: order.currency,
          totalAmount: String(order.totalAmount),
          channelNetAmount:
            order.channelNetAmount === null ||
            order.channelNetAmount === undefined
              ? null
              : String(order.channelNetAmount),
          channelSettlementSource:
            order.channelSettlementSource ?? null,
          settlementStatus:
            order.channelNetAmount === null ||
            order.channelNetAmount === undefined
              ? 'UNSETTLED'
              : 'SETTLED',
          status: order.status,
          providerStatus,
          itemCount: quantity,
          createdAt: order.createdAt,

          profit: profitReport.profit,
          profitBreakdown: profitReport.breakdown,
        };
      }),
    );

    result.sort(
      (a, b) =>
        new Date(String(b.createdAt)).getTime() -
        new Date(String(a.createdAt)).getTime(),
    );

    return {
      total: result.length,
      orders: result,
    };
  }

  async getEsims(orderId: string) {
    const db = this.prisma.client;

    const order = await db.orm.public.Order.where({
      id: orderId,
    }).first();

    if (!order) {
      throw new NotFoundException(`Order not found: ${orderId}`);
    }

    const orderItems = await db.orm.public.OrderItem
      .where({ orderId })
      .all();

    const esims = [];

    for (const orderItem of orderItems) {
      const purchases = await db.orm.public.ProviderPurchase
        .where({ orderItemId: orderItem.id })
        .all();

      for (const purchase of purchases) {
        const esim = await db.orm.public.ESIM
          .where({ providerPurchaseId: purchase.id })
          .first();

        /*
         * Only ISSUED eSIMs are customer-deliverable.
         *
         * PENDING:
         *   Provider has not issued the eSIM yet.
         *
         * REVOKED:
         *   The eSIM has been refunded/revoked and must never
         *   be shown or delivered again.
         */
        if (!esim || esim.status !== 'ISSUED') {
          continue;
        }

        esims.push({
          id: esim.id,
          iccid: esim.iccid,
          qrCode: esim.qrCode,
          lpaCode: esim.lpaCode,
        });
      }
    }

    return esims;
  }

  private async submitProviderPurchase(input: {
    orderId: string;
    channelOrderNo: string;
    buyerEmail?: string;
    providerPurchaseId: string;
    productCode: string;
    idempotencyKey: string;
  }) {
    const db = this.prisma.client;

    /*
     * Record that this particular eSIM purchase is being attempted.
     */
    const purchase = await db.orm.public.ProviderPurchase.where({
      id: input.providerPurchaseId,
    }).first();

    if (!purchase) {
      return;
    }

    const updatedPurchase = await db.orm.public.ProviderPurchase.where({
      id: input.providerPurchaseId,
    }).update({
      status: 'PROCESSING',
      attempts: purchase.attempts + 1,
    });

    if (!updatedPurchase) {
      return;
    }

    try {
      const result = await this.provider.createOrder({
        productCode: input.productCode,
        channelOrderNo: input.channelOrderNo,
        idempotencyKey: input.idempotencyKey,
        email: input.buyerEmail,
      });

      /*
       * Provider accepted the purchase.
       *
       * The actual eSIM has NOT been issued to us yet.
       * We are waiting for eventType = 1.
       */
      await db.orm.public.ProviderPurchase.where({
        id: input.providerPurchaseId,
      }).update({
        status: 'AWAITING_WEBHOOK',
        providerOrderNo: result.providerOrderNo,
        failureCode: null,
        failureMessage: null,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown provider error';

      /*
       * Keep the purchase record.
       *
       * We do NOT create another ProviderPurchase.
       * A future retry will reuse the exact same idempotencyKey.
       */
      await db.orm.public.ProviderPurchase.where({
        id: input.providerPurchaseId,
      }).update({
        status: 'PENDING',
        failureMessage: message,
      });
    }
  }

  async getDetail(orderId: string) {
    const db = this.prisma.client;

    const order = await db.orm.public.Order
      .where({ id: orderId })
      .first();

    if (!order) {
      throw new NotFoundException(`Order not found: ${orderId}`);
    }

    const channel = await db.orm.public.Channel
      .where({ id: order.channelId })
      .first();

    const orderItems = await db.orm.public.OrderItem
      .where({ orderId })
      .all();

    const items = [];

    for (const orderItem of orderItems) {
      const listingVariation = await db.orm.public.ListingVariation
        .where({ id: orderItem.listingVariationId })
        .first();

      const purchases = await db.orm.public.ProviderPurchase
        .where({ orderItemId: orderItem.id })
        .all();

      const purchaseDetails = [];

      for (const purchase of purchases) {
        const esim = await db.orm.public.ESIM
          .where({ providerPurchaseId: purchase.id })
          .first();

        purchaseDetails.push({
          id: purchase.id,
          unitIndex: purchase.unitIndex,
          status: purchase.status,
          attempts: purchase.attempts,
          idempotencyKey: purchase.idempotencyKey,
          providerOrderNo: purchase.providerOrderNo,
          requestedAt: purchase.requestedAt,
          completedAt: purchase.completedAt,
          failureCode: purchase.failureCode,
          failureMessage: purchase.failureMessage,

          esim: esim
            ? {
                id: esim.id,
                status: esim.status,
                iccid: esim.iccid,
                qrCode: esim.qrCode,
                lpaCode: esim.lpaCode,
                deliveredAt: esim.deliveredAt,
                revokedAt: esim.revokedAt,
                createdAt: esim.createdAt,
                updatedAt: esim.updatedAt,
              }
            : null,
        });
      }

      items.push({
        id: orderItem.id,
        listingVariationId: orderItem.listingVariationId,
        quantity: orderItem.quantity,
        unitSellingPrice: orderItem.unitSellingPrice,
        providerUnitCost: orderItem.providerUnitCost,
        exchangeRate: orderItem.exchangeRate,
        currency: orderItem.currency,
        providerCurrency: orderItem.providerCurrency,

        listingVariation: listingVariation
          ? {
              id: listingVariation.id,
              sku: listingVariation.sku,
              title: listingVariation.displayName,
            }
          : null,

        providerPurchases: purchaseDetails,
      });
    }

    return {
      id: order.id,
      channel: channel?.code ?? order.channelId,
      channelName: channel?.name ?? order.channelId,
      channelOrderId: order.channelOrderId,

      status: order.status,
      buyerEmail: order.buyerEmail,

      currency: order.currency,
      totalAmount: order.totalAmount,

      channelGrossAmount: order.channelGrossAmount,
      channelFeeAmount: order.channelFeeAmount,
      channelNetAmount: order.channelNetAmount,
      channelSettlementSource: order.channelSettlementSource,

      createdAt: order.createdAt,
      updatedAt: order.updatedAt,

      items,
    };
  }
}
