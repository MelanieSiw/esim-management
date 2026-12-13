import { Test, TestingModule } from '@nestjs/testing';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { jest } from '@jest/globals';

type CustomerEsim = {
  id: string;
  iccid: string | null;
  qrCode: string | null;
  lpaCode: string | null;
};

describe('OrdersController', () => {
  let controller: OrdersController;

  let ordersService: {
    create: jest.Mock;
    getEsims: jest.Mock<() => Promise<CustomerEsim[]>>;
  };

  beforeEach(async () => {
    ordersService = {
      create: jest.fn(),
      getEsims: jest.fn<() => Promise<CustomerEsim[]>>(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [
        {
          provide: OrdersService,
          useValue: ordersService,
        },
      ],
    }).compile();

    controller = module.get<OrdersController>(OrdersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('gets eSIMs for an order', async () => {
    const result: CustomerEsim[] = [
      {
        id: 'esim-1',
        iccid: '8988212345678901234',
        qrCode: 'LPA:1$test.activation.server$ABC123',
        lpaCode: 'LPA:1$test.activation.server$ABC123',
      },
    ];

    ordersService.getEsims.mockResolvedValue(result);

    const response = await controller.getEsims('order-123');

    expect(response).toEqual(result);
    expect(ordersService.getEsims).toHaveBeenCalledWith('order-123');
  });
});