import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { db } from '../prisma/db.js';

export type CreateRefundInput = {
  providerPurchaseId: string;
  amount: string;
  source: 'WEBSITE' | 'SHOPEE' | 'LAZADA';
  externalRefundId?: string;
  reason?: string;
};

@Injectable()
export class RefundsService {
  async createRefund(input: CreateRefundInput) {
    return db.transaction(async (tx) => {
      const purchase = await tx.orm.public.ProviderPurchase
        .where({
          id: input.providerPurchaseId,
        })
        .first();

      if (!purchase) {
        throw new NotFoundException(
          `Provider purchase ${input.providerPurchaseId} not found.`,
        );
      }

      const esim = await tx.orm.public.ESIM
        .where({
          providerPurchaseId: purchase.id,
        })
        .first();

      if (!esim) {
        throw new BadRequestException(
          'Cannot refund a provider purchase without an eSIM.',
        );
      }

      if (purchase.status === 'REFUNDED') {
        throw new BadRequestException(
          'This provider purchase has already been refunded.',
        );
      }

      if (esim.status === 'REVOKED') {
        throw new BadRequestException(
          'This eSIM has already been revoked.',
        );
      }

      if (esim.status !== 'ISSUED' && esim.status !== 'PENDING') {
        throw new BadRequestException(
          `Only issued eSIMs can be refunded. Current status: ${esim.status}.`,
        );
      }

      const amount = Number(input.amount);

      if (!Number.isFinite(amount) || amount <= 0) {
        throw new BadRequestException(
          'Refund amount must be greater than zero.',
        );
      }

      const orderItem = await tx.orm.public.OrderItem
        .where({
          id: purchase.orderItemId,
        })
        .first();

      if (!orderItem) {
        throw new NotFoundException(
          `Order item ${purchase.orderItemId} not found.`,
        );
      }

      if (amount > Number(orderItem.unitSellingPrice)) {
        throw new BadRequestException(
          'Refund amount cannot exceed the unit selling price.',
        );
      }

      const existingRefund = await tx.orm.public.Refund
        .where({
          providerPurchaseId: purchase.id,
        })
        .first();

      if (existingRefund) {
        throw new BadRequestException(
          'This eSIM already has a refund record.',
        );
      }

      const refund = await tx.orm.public.Refund.create({
        id: crypto.randomUUID(),
        orderId: orderItem.orderId,
        orderItemId: orderItem.id,
        providerPurchaseId: purchase.id,
        source: input.source,
        externalRefundId: input.externalRefundId ?? null,
        amount: input.amount,
        currency: orderItem.currency,
        reason: input.reason ?? null,
        status: 'COMPLETED',
        refundedAt: new Date(),
      });

      await tx.orm.public.ProviderPurchase
        .where({
          id: purchase.id,
        })
        .update({
          status: 'REFUNDED',
        });

      await tx.orm.public.ESIM
        .where({
          id: esim.id,
        })
        .update({
          status: 'REVOKED',
          revokedAt: new Date(),
        });

      return refund;
    });
  }

  async recordProviderCredit(input: {
    providerPurchaseId: string;
    amount: string;
    currency?: string;
    reference?: string;
    notes?: string;
  }) {
    const purchase = await db.orm.public.ProviderPurchase
      .where({
        id: input.providerPurchaseId,
      })
      .first();

    if (!purchase) {
      throw new NotFoundException(
        `Provider purchase ${input.providerPurchaseId} not found.`,
      );
    }

    const amount = Number(input.amount);

    if (!Number.isFinite(amount) || amount < 0) {
      throw new BadRequestException(
        'Provider credit amount cannot be negative.',
      );
    }

    return db.orm.public.ProviderCredit.create({
      id: crypto.randomUUID(),
      providerPurchaseId: purchase.id,
      amount: input.amount,
      currency: input.currency ?? 'USD',
      status: 'RECORDED',
      reference: input.reference ?? null,
      notes: input.notes ?? null,
      creditedAt: new Date(),
    });
  }
}