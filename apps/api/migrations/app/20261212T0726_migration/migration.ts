#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/63afcdc647c2fba48afa05ddbe7648e139de5ea6044eeb9516e8bc12fe874ba8/contract';
import endContract from '../../snapshots/63afcdc647c2fba48afa05ddbe7648e139de5ea6044eeb9516e8bc12fe874ba8/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/adbdb9421455eb55cea802e6184e763ff1bf0df04ff8708ce206e5cf15e2014c/contract';
import startContract from '../../snapshots/adbdb9421455eb55cea802e6184e763ff1bf0df04ff8708ce206e5cf15e2014c/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, placeholder } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations(): Promise<any>[] {
    return [
      this.alterColumnType({
        schema: 'public',
        table: 'ProviderProduct',
        column: 'countryCodeList',
        type: 'json',
        using: '"countryCodeList"::json',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'ProviderProduct',
        column: 'dataLimited',
        type: 'text',
        using: '"dataLimited"::text',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'ProviderProduct',
        column: 'mccList',
        type: 'json',
        using: '"mccList"::json',
      }),
      this.dropNotNull({ schema: 'public', table: 'ProviderProduct', column: 'mccList' }),
      this.alterColumnType({
        schema: 'public',
        table: 'ProviderProduct',
        column: 'periodType',
        type: 'int4',
        using: '"periodType"::int4',
      }),
      this.dropNotNull({ schema: 'public', table: 'ProviderProduct', column: 'periodType' }),
      this.alterColumnType({
        schema: 'public',
        table: 'ProviderProduct',
        column: 'highSpeed',
        type: 'text',
        using: '"highSpeed"::text',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'ProviderProduct',
        column: 'limitSpeed',
        type: 'text',
        using: '"limitSpeed"::text',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
