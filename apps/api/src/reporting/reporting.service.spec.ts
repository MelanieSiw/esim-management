import { BadRequestException, NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { ReportingService } from './reporting.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('ReportingService', () => {
  let service: ReportingService;
  let prisma: PrismaService;

  beforeEach(() => {
    prisma = new PrismaService();
    service = new ReportingService(prisma);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('getOrderProfit', () => {
    it('calculates profit for a normal profitable order', async () => {
      const channel = {
        id: 'channel-1',
        code: 'WEBSITE',
      };

      const order = {
        id: 'order-1',
        channelId: channel.id,
        currency: 'MYR',
        channelGrossAmount: '105.00',
        channelFeeAmount: '5.00',
        channelNetAmount: '100.00',
        channelSettlementSource: 'WEBSITE_ORDER',
      };

      const orderItem = {
        id: 'item-1',
        orderId: order.id,
        quantity: 1,
        providerUnitCost: '10.0000',
        exchangeRate: '4.000000',
      };

      const purchase = {
        id: 'purchase-1',
        orderItemId: orderItem.id,
      };

      jest
        .spyOn(prisma.client.orm.public.Order, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(order),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.Channel, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(channel),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.OrderItem, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([orderItem]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.ProviderPurchase, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([purchase]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.Refund, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.ProviderCredit, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([]),
        } as any);

      const result = await service.getOrderProfit(order.id);

      expect(result.status).toBe('SETTLED');
      expect(result.profit).toBe('60.00');

      expect(result.breakdown).toEqual({
        channelGrossAmount: '105.00',
        channelFeeAmount: '5.00',
        channelNetAmount: '100.00',
        channelSettlementSource: 'WEBSITE_ORDER',
        buyerRefunds: '0.00',
        providerCost: '40.00',
        providerCredits: '0.00',
      });
    });

    it('subtracts a partial buyer refund from profit', async () => {
      const channel = {
        id: 'channel-1',
        code: 'SHOPEE',
      };

      const order = {
        id: 'order-2',
        channelId: channel.id,
        currency: 'MYR',
        channelGrossAmount: '105.00',
        channelFeeAmount: '5.00',
        channelNetAmount: '100.00',
        channelSettlementSource: 'SHOPEE_SETTLEMENT',
      };

      const orderItem = {
        id: 'item-2',
        orderId: order.id,
        quantity: 1,
        providerUnitCost: '10.0000',
        exchangeRate: '4.000000',
      };

      const purchase = {
        id: 'purchase-2',
        orderItemId: orderItem.id,
      };

      const refund = {
        id: 'refund-1',
        providerPurchaseId: purchase.id,
        amount: '20.00',
        currency: 'MYR',
        status: 'COMPLETED',
      };

      jest
        .spyOn(prisma.client.orm.public.Order, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(order),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.Channel, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(channel),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.OrderItem, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([orderItem]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.ProviderPurchase, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([purchase]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.Refund, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([refund]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.ProviderCredit, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([]),
        } as any);

      const result = await service.getOrderProfit(order.id);

      expect(result.profit).toBe('40.00');
      expect(result.breakdown?.buyerRefunds).toBe('20.00');
    });

    it('adds provider credits back into profit', async () => {
      const channel = {
        id: 'channel-1',
        code: 'SHOPEE',
      };

      const order = {
        id: 'order-3',
        channelId: channel.id,
        currency: 'MYR',
        channelGrossAmount: '105.00',
        channelFeeAmount: '5.00',
        channelNetAmount: '100.00',
        channelSettlementSource: 'SHOPEE_SETTLEMENT',
      };

      const orderItem = {
        id: 'item-3',
        orderId: order.id,
        quantity: 1,
        providerUnitCost: '10.0000',
        exchangeRate: '4.000000',
      };

      const purchase = {
        id: 'purchase-3',
        orderItemId: orderItem.id,
      };

      const refund = {
        id: 'refund-2',
        providerPurchaseId: purchase.id,
        amount: '20.00',
        currency: 'MYR',
        status: 'COMPLETED',
      };

      const credit = {
        id: 'credit-1',
        providerPurchaseId: purchase.id,
        amount: '2.5000',
        currency: 'USD',
        status: 'RECORDED',
      };

      jest
        .spyOn(prisma.client.orm.public.Order, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(order),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.Channel, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(channel),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.OrderItem, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([orderItem]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.ProviderPurchase, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([purchase]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.Refund, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([refund]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.ProviderCredit, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([credit]),
        } as any);

      const result = await service.getOrderProfit(order.id);

      expect(result.profit).toBe('50.00');
      expect(result.breakdown?.providerCredits).toBe('10.00');
    });

    it('returns unsettled when channel settlement is missing', async () => {
      const channel = {
        id: 'channel-1',
        code: 'LAZADA',
      };

      const order = {
        id: 'order-4',
        channelId: channel.id,
        currency: 'MYR',
        channelGrossAmount: null,
        channelFeeAmount: null,
        channelNetAmount: null,
        channelSettlementSource: null,
      };

      jest
        .spyOn(prisma.client.orm.public.Order, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(order),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.Channel, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(channel),
        } as any);

      const result = await service.getOrderProfit(order.id);

      expect(result.status).toBe('UNSETTLED');
      expect(result.profit).toBeNull();
      expect(result.breakdown).toBeNull();
    });

    it('handles multiple eSIMs when calculating provider cost', async () => {
      const channel = {
        id: 'channel-1',
        code: 'WEBSITE',
      };

      const order = {
        id: 'order-5',
        channelId: channel.id,
        currency: 'MYR',
        channelGrossAmount: '100.00',
        channelFeeAmount: '0.00',
        channelNetAmount: '100.00',
        channelSettlementSource: 'WEBSITE_ORDER',
      };

      const orderItem = {
        id: 'item-5',
        orderId: order.id,
        quantity: 2,
        providerUnitCost: '2.0000',
        exchangeRate: '4.000000',
      };

      const purchases = [
        {
          id: 'purchase-5-1',
          orderItemId: orderItem.id,
        },
        {
          id: 'purchase-5-2',
          orderItemId: orderItem.id,
        },
      ];

      jest
        .spyOn(prisma.client.orm.public.Order, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(order),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.Channel, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(channel),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.OrderItem, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([orderItem]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.ProviderPurchase, 'where')
        .mockImplementation(
          ((filter: { orderItemId?: string }) => {
            if (filter?.orderItemId === orderItem.id) {
              return {
                all: jest.fn().mockResolvedValue(purchases),
              } as any;
            }

            return {
              all: jest.fn().mockResolvedValue([]),
            } as any;
          }) as any,
        );

      jest
        .spyOn(prisma.client.orm.public.Refund, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([]),
        } as any);

      jest
        .spyOn(prisma.client.orm.public.ProviderCredit, 'where')
        .mockReturnValue({
          all: jest.fn().mockResolvedValue([]),
        } as any);

      const result = await service.getOrderProfit(order.id);

      expect(result.profit).toBe('84.00');
      expect(result.breakdown?.providerCost).toBe('16.00');
    });

    it('throws when the order does not exist', async () => {
      jest
        .spyOn(prisma.client.orm.public.Order, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(null),
        } as any);

      await expect(
        service.getOrderProfit('missing-order'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getProfitReport', () => {
    it('rejects an unsupported channel', async () => {
      jest
        .spyOn(prisma.client.orm.public.Channel, 'where')
        .mockReturnValue({
          first: jest.fn().mockResolvedValue(null),
        } as any);

      await expect(
        service.getProfitReport('INVALID'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});