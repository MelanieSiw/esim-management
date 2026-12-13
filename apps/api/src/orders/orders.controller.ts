import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';

import { CreateOrderDto } from './dto/create-order.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
  ) {}

  @Get()
  list(
    @Query('channel') channel?: string,
  ) {
    return this.ordersService.list(channel);
  }

  @Post()
  create(@Body() dto: CreateOrderDto) {
    return this.ordersService.create(dto);
  }

  @Get(':orderId')
  getDetail(@Param('orderId') orderId: string) {
    return this.ordersService.getDetail(orderId);
 }

  @Get(':orderId/esims')
  getEsims(@Param('orderId') orderId: string) {
    return this.ordersService.getEsims(orderId);
  }
}