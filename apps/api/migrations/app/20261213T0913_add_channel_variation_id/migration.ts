#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/31aa5d9a54ce42af444ede613dd83436eeac524022b2155654f5f797eda2298e/contract';
import startContract from '../../snapshots/31aa5d9a54ce42af444ede613dd83436eeac524022b2155654f5f797eda2298e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/8a080853bd95d81a7eb07d43c8a271da997775c1564f80dd8d5d4c69b1cf9357/contract';
import endContract from '../../snapshots/8a080853bd95d81a7eb07d43c8a271da997775c1564f80dd8d5d4c69b1cf9357/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'ListingVariation',
        column: col('channelVariationId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
