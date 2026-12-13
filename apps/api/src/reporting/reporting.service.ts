import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { db } from '../prisma/db.js';
import { PrismaService } from '../prisma/prisma.service.js';

type OrderProfitBreakdown = {
  channelGrossAmount: string | null;
  channelFeeAmount: string | null;
  channelNetAmount: string | null;
  channelSettlementSource: string | null;
  buyerRefunds: string;
  providerCost: string;
  providerCredits: string;
};

export type OrderProfitReport = {
  orderId: string;
  channel: string;
  currency: 'MYR';
  status: 'SETTLED' | 'UNSETTLED';
  profit: string | null;
  breakdown: OrderProfitBreakdown | null;
};

type ChannelProfit = {
  channel: string;
  currency: 'MYR';
  settledOrders: number;
  unsettledOrders: number;
  grossSales: string;
  channelFees: string;
  netSettlement: string;
  buyerRefunds: string;
  providerCost: string;
  providerCredits: string;
  profit: string;
};

export type ProfitReport = {
  currency: 'MYR';
  channels: ChannelProfit[];
  totals: {
    settledOrders: number;
    unsettledOrders: number;
    grossSales: string;
    channelFees: string;
    netSettlement: string;
    buyerRefunds: string;
    providerCost: string;
    providerCredits: string;
    profit: string;
  };
};

@Injectable()
export class ReportingService {
  constructor(private readonly prisma: PrismaService) {}

  async getOrderProfit(
    orderId: string,
  ): Promise<OrderProfitReport> {
    const db = this.prisma.client;

    const order = await db.orm.public.Order
      .where({
        id: orderId,
      })
      .first();

    if (!order) {
      throw new NotFoundException(
        `Order ${orderId} not found`,
      );
    }

    const channel = await db.orm.public.Channel
      .where({
        id: order.channelId,
      })
      .first();

    if (!channel) {
      throw new NotFoundException(
        `Channel ${order.channelId} not found`,
      );
    }

    if (order.channelNetAmount === null) {
      return {
        orderId: order.id,
        channel: channel.code,
        currency: 'MYR',
        status: 'UNSETTLED',
        profit: null,
        breakdown: null,
      };
    }

    const financials = await this.calculateOrderFinancials(
      order.id,
    );

    const profitCents =
      financials.netSettlementCents -
      financials.buyerRefundsCents -
      financials.providerCostCents +
      financials.providerCreditsCents;

    return {
      orderId: order.id,
      channel: channel.code,
      currency: 'MYR',
      status: 'SETTLED',
      profit: this.fromCents(profitCents),
      breakdown: {
        channelGrossAmount: order.channelGrossAmount,
        channelFeeAmount: order.channelFeeAmount,
        channelNetAmount: order.channelNetAmount,
        channelSettlementSource:
          order.channelSettlementSource,
        buyerRefunds: this.fromCents(
          financials.buyerRefundsCents,
        ),
        providerCost: this.fromCents(
          financials.providerCostCents,
        ),
        providerCredits: this.fromCents(
          financials.providerCreditsCents,
        ),
      },
    };
  }

  async getProfitReport(
    channelCode?: string,
  ): Promise<ProfitReport> {
    const db = this.prisma.client;

    let channels;

    if (channelCode) {
      const normalizedCode = channelCode.trim().toUpperCase();

      const channel = await db.orm.public.Channel
        .where({
          code: normalizedCode,
        })
        .first();

      if (!channel) {
        throw new BadRequestException(
          `Unsupported channel: ${normalizedCode}`,
        );
      }

      channels = [channel];
    } else {
      channels = await db.orm.public.Channel.all();
    }

    const reports: ChannelProfit[] = [];

    for (const channel of channels) {
      const orders = await db.orm.public.Order
        .where({
          channelId: channel.id,
        })
        .all();

      let settledOrders = 0;
      let unsettledOrders = 0;

      let grossSalesCents = 0;
      let channelFeesCents = 0;
      let netSettlementCents = 0;
      let buyerRefundsCents = 0;
      let providerCostCents = 0;
      let providerCreditsCents = 0;

      for (const order of orders) {
        if (order.channelNetAmount === null) {
          unsettledOrders += 1;
          continue;
        }

        settledOrders += 1;

        const financials =
          await this.calculateOrderFinancials(order.id);

        grossSalesCents += this.toCents(
          order.channelGrossAmount,
        );

        channelFeesCents += this.toCents(
          order.channelFeeAmount,
        );

        netSettlementCents +=
          financials.netSettlementCents;

        buyerRefundsCents +=
          financials.buyerRefundsCents;

        providerCostCents +=
          financials.providerCostCents;

        providerCreditsCents +=
          financials.providerCreditsCents;
      }

      const profitCents =
        netSettlementCents -
        buyerRefundsCents -
        providerCostCents +
        providerCreditsCents;

      reports.push({
        channel: channel.code,
        currency: 'MYR',
        settledOrders,
        unsettledOrders,
        grossSales: this.fromCents(
          grossSalesCents,
        ),
        channelFees: this.fromCents(
          channelFeesCents,
        ),
        netSettlement: this.fromCents(
          netSettlementCents,
        ),
        buyerRefunds: this.fromCents(
          buyerRefundsCents,
        ),
        providerCost: this.fromCents(
          providerCostCents,
        ),
        providerCredits: this.fromCents(
          providerCreditsCents,
        ),
        profit: this.fromCents(
          profitCents,
        ),
      });
    }

    return {
      currency: 'MYR',
      channels: reports,
      totals: {
        settledOrders: reports.reduce(
          (sum, report) =>
            sum + report.settledOrders,
          0,
        ),
        unsettledOrders: reports.reduce(
          (sum, report) =>
            sum + report.unsettledOrders,
          0,
        ),
        grossSales: this.fromCents(
          reports.reduce(
            (sum, report) =>
              sum + this.toCents(report.grossSales),
            0,
          ),
        ),
        channelFees: this.fromCents(
          reports.reduce(
            (sum, report) =>
              sum + this.toCents(report.channelFees),
            0,
          ),
        ),
        netSettlement: this.fromCents(
          reports.reduce(
            (sum, report) =>
              sum + this.toCents(report.netSettlement),
            0,
          ),
        ),
        buyerRefunds: this.fromCents(
          reports.reduce(
            (sum, report) =>
              sum + this.toCents(report.buyerRefunds),
            0,
          ),
        ),
        providerCost: this.fromCents(
          reports.reduce(
            (sum, report) =>
              sum + this.toCents(report.providerCost),
            0,
          ),
        ),
        providerCredits: this.fromCents(
          reports.reduce(
            (sum, report) =>
              sum + this.toCents(
                report.providerCredits,
              ),
            0,
          ),
        ),
        profit: this.fromCents(
          reports.reduce(
            (sum, report) =>
              sum + this.toCents(report.profit),
            0,
          ),
        ),
      },
    };
  }

  private async calculateOrderFinancials(
    orderId: string,
  ) {
    const db = this.prisma.client;

    const order = await db.orm.public.Order
      .where({
        id: orderId,
      })
      .first();

    if (!order) {
      throw new NotFoundException(
        `Order ${orderId} not found`,
      );
    }

    const orderItems = await db.orm.public.OrderItem
      .where({
        orderId: order.id,
      })
      .all();

    let providerCostCents = 0;
    let buyerRefundsCents = 0;
    let providerCreditsCents = 0;

    for (const orderItem of orderItems) {
      const unitCostMyr =
        Number(orderItem.providerUnitCost) *
        Number(orderItem.exchangeRate);

      providerCostCents += Math.round(
        unitCostMyr *
          orderItem.quantity *
          100,
      );

      const purchases =
        await db.orm.public.ProviderPurchase
          .where({
            orderItemId: orderItem.id,
          })
          .all();

      for (const purchase of purchases) {
        const refunds =
          await db.orm.public.Refund
            .where({
              providerPurchaseId:
                purchase.id,
            })
            .all();

        for (const refund of refunds) {
          if (refund.status !== 'COMPLETED') {
            continue;
          }

          buyerRefundsCents +=
            this.toMyrCents(
              refund.amount,
              refund.currency,
              orderItem.exchangeRate,
            );
        }

        const credits =
          await db.orm.public.ProviderCredit
            .where({
              providerPurchaseId:
                purchase.id,
            })
            .all();

        for (const credit of credits) {
          if (credit.status !== 'RECORDED') {
            continue;
          }

          providerCreditsCents +=
            this.toMyrCents(
              credit.amount,
              credit.currency,
              orderItem.exchangeRate,
            );
        }
      }
    }

    return {
      netSettlementCents:
        this.toCents(order.channelNetAmount),

      buyerRefundsCents,
      providerCostCents,
      providerCreditsCents,
    };
  }

  private toMyrCents(
    amount: string,
    currency: string,
    exchangeRate: string,
  ): number {
    const value = Number(amount);

    if (!Number.isFinite(value)) {
      throw new BadRequestException(
        `Invalid monetary value: ${amount}`,
      );
    }

    if (currency === 'MYR') {
      return Math.round(value * 100);
    }

    if (currency === 'USD') {
      return Math.round(
        value *
          Number(exchangeRate) *
          100,
      );
    }

    throw new BadRequestException(
      `Unsupported financial currency: ${currency}`,
    );
  }

  private toCents(
    value: string | null,
  ): number {
    if (value === null) {
      return 0;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      throw new BadRequestException(
        `Invalid monetary value: ${value}`,
      );
    }

    return Math.round(number * 100);
  }

  private fromCents(cents: number): string {
    return (cents / 100).toFixed(2);
  }
}