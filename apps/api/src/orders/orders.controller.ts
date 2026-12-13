import { Body, Controller, Param, Post, Get } from '@nestjs/common';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  create(@Body() dto: CreateOrderDto) {
    return this.ordersService.create(dto);
  }

  @Get(':orderId/esims')
  getEsims(@Param('orderId') orderId: string) {
    return this.ordersService.getEsims(orderId);
  }
}