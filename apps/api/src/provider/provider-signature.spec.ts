import { generateWebhookSignature } from './provider-signature.js';

describe('generateWebhookSignature', () => {
  it('generates the provider-compatible MD5 signature', () => {
    const payload = {
      code: '0000',
      msg: 'success',
      timestamp: '2025-11-10T14:26:05Z',
      sign: 'should-be-ignored',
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
    };

    const signature = generateWebhookSignature(
      payload,
      'test-secret',
    );

    expect(signature).toHaveLength(32);
    expect(signature).toMatch(/^[a-f0-9]{32}$/);
  });

  it('ignores the sign field itself', () => {
    const payloadWithoutSign = {
      code: '0000',
      msg: 'success',
      data: {
        eventType: 1,
      },
    };

    const payloadWithSign = {
      ...payloadWithoutSign,
      sign: 'anything',
    };

    expect(
      generateWebhookSignature(
        payloadWithSign,
        'test-secret',
      ),
    ).toBe(
      generateWebhookSignature(
        payloadWithoutSign,
        'test-secret',
      ),
    );
  });

  it('ignores null and empty values', () => {
    const basePayload = {
      code: '0000',
      msg: 'success',
      data: {
        eventType: 1,
      },
    };

    const payloadWithEmptyValues = {
      ...basePayload,
      empty: '',
      nothing: null,
    };

    expect(
      generateWebhookSignature(
        payloadWithEmptyValues,
        'test-secret',
      ),
    ).toBe(
      generateWebhookSignature(
        basePayload,
        'test-secret',
      ),
    );
  });
});