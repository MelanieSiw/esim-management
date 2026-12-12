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
          idempotencyKey:
            '550e8400-e29b-41d4-a716-446655440000',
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
});