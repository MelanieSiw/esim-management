import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

import { timingSafeEqual } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service.js';
import { generateWebhookSignature } from './provider-signature.js';

export type CreateProviderOrderInput = {
  productCode: string;
  channelOrderNo: string;
  idempotencyKey: string;
  email?: string;
  startDate?: string;
};

export type CreateProviderOrderResult = {
  providerOrderNo: string;
};

type ProviderResponse = {
  code: string;
  msg: string;
  data?: {
    orderNo?: string;
  };
};

type ProviderWebhookPayload = {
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

@Injectable()
export class ProviderService {
  private readonly baseUrl =
    process.env.PROVIDER_BASE_URL ?? 'https://provider.example.com/openapi';

  private readonly accessToken = process.env.PROVIDER_ACCESS_TOKEN ?? '';

  constructor(private readonly prisma: PrismaService) {}

  async createOrder(
    input: CreateProviderOrderInput,
  ): Promise<CreateProviderOrderResult> {
    if (!this.accessToken) {
      throw new ServiceUnavailableException(
        'Provider access token is not configured.',
      );
    }

    const response = await fetch(`${this.baseUrl}/eSIMApi/v2/order/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        productCode: input.productCode,
        channelOrderNo: input.channelOrderNo,
        idempotencyKey: input.idempotencyKey,
        ...(input.startDate ? { startDate: input.startDate } : {}),
        ...(input.email ? { email: input.email } : {}),
      }),
    });

    if (!response.ok) {
      throw new BadGatewayException(`Provider HTTP error: ${response.status}`);
    }

    let result: ProviderResponse;

    try {
      result = (await response.json()) as ProviderResponse;
    } catch {
      throw new BadGatewayException('Provider returned invalid JSON.');
    }

    if (result.code !== '0000') {
      throw new BadGatewayException(
        `Provider rejected order: ${result.code} ${result.msg}`,
      );
    }

    if (!result.data?.orderNo) {
      throw new BadGatewayException(
        'Provider response did not contain an order number.',
      );
    }

    return {
      providerOrderNo: result.data.orderNo,
    };
  }

  async handleWebhook(payload: ProviderWebhookPayload): Promise<void> {
    this.verifyWebhookSignature(payload);

    const eventType = payload.data?.eventType;

    if (eventType !== 1) {
        return;
    }

    const idempotencyKey = payload.data?.idempotencyKey;

    if (!idempotencyKey) {
        return;
    }

    const eventCode = payload.code ?? 'UNKNOWN';
    const providerOrderNo = payload.data?.orderInfo?.orderNo ?? 'NO_ORDER';
    const eventKey = `ESIM_PROVIDER:1:${idempotencyKey}:${providerOrderNo}:${eventCode}`;

    const db = this.prisma.client;

    try {
        await db.transaction(async (tx) => {
        await tx.orm.public.WebhookEvent.create({
            provider: 'ESIM_PROVIDER',
            eventType: 1,
            eventKey,
            signature: payload.sign ?? null,
            payload: JSON.stringify(payload),
            status: 'RECEIVED',
        });

        const purchase = await tx.orm.public.ProviderPurchase.where({
            idempotencyKey,
        }).first();

        if (!purchase) {
            await tx.orm.public.WebhookEvent.where({ eventKey }).update({
            status: 'IGNORED',
            processedAt: new Date(),
            errorMessage: 'Provider purchase not found.',
            });

            return;
        }

        if (purchase.status === 'REFUNDED') {
            await tx.orm.public.WebhookEvent.where({ eventKey }).update({
                status: 'IGNORED',
                processedAt: new Date(),
                errorMessage:
                'Provider webhook ignored because the purchase was already refunded.',
            });

            return;
        }

        if (payload.code !== '0000') {
            await tx.orm.public.ProviderPurchase.where({
            id: purchase.id,
            }).update({
            status: 'FAILED',
            failureCode: payload.code ?? null,
            failureMessage: payload.msg ?? null,
            });

            await tx.orm.public.WebhookEvent.where({ eventKey }).update({
            status: 'PROCESSED',
            processedAt: new Date(),
            });

            return;
        }

        const orderInfo = payload.data?.orderInfo;

        if (!orderInfo?.orderNo || !orderInfo.iccid || !orderInfo.qrCode) {
            await tx.orm.public.WebhookEvent.where({ eventKey }).update({
            status: 'FAILED',
            processedAt: new Date(),
            errorMessage: 'Successful webhook is missing eSIM information.',
            });

            return;
        }

        const lpaCode = orderInfo.qrCode.startsWith('LPA:')
            ? orderInfo.qrCode
            : null;

        await tx.orm.public.ProviderPurchase.where({
            id: purchase.id,
        }).update({
            status: 'ISSUED',
            providerOrderNo: orderInfo.orderNo,
            completedAt: new Date(),
            failureCode: null,
            failureMessage: null,
        });

        await tx.orm.public.ESIM.where({
            providerPurchaseId: purchase.id,
        }).update({
            status: 'ISSUED',
            iccid: orderInfo.iccid,
            qrCode: orderInfo.qrCode,
            lpaCode,
        });

        await tx.orm.public.WebhookEvent.where({ eventKey }).update({
            status: 'PROCESSED',
            processedAt: new Date(),
            errorMessage: null,
        });
        });
    } catch (error) {
        const message =
        error instanceof Error ? error.message : 'Unknown webhook error';

        if (
        message.includes('WebhookEvent') &&
        message.includes('eventKey')
        ) {
        return;
        }

        throw error;
    }
  }

  private verifyWebhookSignature(payload: ProviderWebhookPayload): void {
    const receivedSign = payload.sign;

    if (!receivedSign) {
      throw new UnauthorizedException('Provider webhook signature is missing.');
    }

    const secret = process.env.PROVIDER_WEBHOOK_SECRET ?? '';

    if (!secret) {
      throw new ServiceUnavailableException(
        'Provider webhook secret is not configured.',
      );
    }

    const expectedSign = generateWebhookSignature(
      payload as unknown as Record<string, unknown>,
      secret,
    );

    const received = Buffer.from(receivedSign, 'utf8');
    const expected = Buffer.from(expectedSign, 'utf8');

    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    ) {
      throw new UnauthorizedException('Invalid provider webhook signature.');
    }
  }
}
