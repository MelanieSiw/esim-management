import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

const DEFAULT_MARKUP = '1.5';
const DEFAULT_USD_TO_MYR = '4.00';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async getPricing() {
    const db = this.prisma.client;

    const markupSetting = await db.orm.public.Setting
      .where({ key: 'markup' })
      .first();

    const fxSetting = await db.orm.public.Setting
      .where({ key: 'usd_to_myr' })
      .first();

    return {
      markup: markupSetting?.value ?? DEFAULT_MARKUP,
      usdToMyr: fxSetting?.value ?? DEFAULT_USD_TO_MYR,
    };
  }

  async updatePricing(input: {
    markup: number;
    usdToMyr: number;
  }) {
    if (
      !Number.isFinite(input.markup) ||
      input.markup <= 0
    ) {
      throw new BadRequestException(
        'Markup must be greater than zero.',
      );
    }

    if (
      !Number.isFinite(input.usdToMyr) ||
      input.usdToMyr <= 0
    ) {
      throw new BadRequestException(
        'USD to MYR exchange rate must be greater than zero.',
      );
    }

    const db = this.prisma.client;

    await db.orm.public.Setting.upsert({
    create: {
        key: 'markup',
        value: input.markup.toFixed(4),
    },
    update: {
        value: input.markup.toFixed(4),
    },
    conflictOn: {
        key: 'markup',
    },
    });

    await db.orm.public.Setting.upsert({
    create: {
        key: 'usd_to_myr',
        value: input.usdToMyr.toFixed(6),
    },
    update: {
        value: input.usdToMyr.toFixed(6),
    },
    conflictOn: {
        key: 'usd_to_myr',
    },
    });

    return this.getPricing();
  }
}