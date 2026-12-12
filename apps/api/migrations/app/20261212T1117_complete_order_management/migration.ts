#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/31aa5d9a54ce42af444ede613dd83436eeac524022b2155654f5f797eda2298e/contract';
import endContract from '../../snapshots/31aa5d9a54ce42af444ede613dd83436eeac524022b2155654f5f797eda2298e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/63afcdc647c2fba48afa05ddbe7648e139de5ea6044eeb9516e8bc12fe874ba8/contract';
import startContract from '../../snapshots/63afcdc647c2fba48afa05ddbe7648e139de5ea6044eeb9516e8bc12fe874ba8/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Setting',
        columns: [
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('value', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['key'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'ESIM',
        column: col('revokedAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Listing',
        column: col('channelListingId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Listing',
        column: col('tier1Name', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Listing',
        column: col('tier2Name', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ListingVariation',
        column: col('priceSyncError', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ListingVariation',
        column: col('priceSyncStatus', 'text', {
          notNull: true,
          default: lit('PENDING'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ListingVariation',
        column: col('priceSyncedAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('buyerEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('channelNetAmount', 'numeric(12,2)', {
          codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 12, scale: 2 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('channelSettlementSource', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ProviderPurchase',
        column: col('attempts', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ProviderPurchase',
        column: col('failureCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ProviderPurchase',
        column: col('failureMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Refund',
        column: col('externalRefundId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addRequiredColumnToEmptyTable({
        schema: 'public',
        table: 'Refund',
        column: 'providerPurchaseId',
        type: 'text',
      }),
      this.addRequiredColumnToEmptyTable({
        schema: 'public',
        table: 'Refund',
        column: 'source',
        type: 'text',
      }),
      this.addUnique({
        schema: 'public',
        table: 'Listing',
        constraint: 'Listing_channelId_channelListingId_key',
        columns: ['channelId', 'channelListingId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Refund',
        constraint: 'Refund_source_externalRefundId_providerPurchaseId_key',
        columns: ['source', 'externalRefundId', 'providerPurchaseId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ESIM',
        index: 'ESIM_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Order',
        index: 'Order_channelId_createdAt_idx_894b51cd',
        columns: ['channelId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Refund',
        index: 'Refund_providerPurchaseId_idx_394b46ba',
        columns: ['providerPurchaseId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Refund',
        index: 'Refund_source_createdAt_idx_ca471564',
        columns: ['source', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookEvent',
        index: 'WebhookEvent_createdAt_idx_9575dbd7',
        columns: ['createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookEvent',
        index: 'WebhookEvent_provider_eventType_idx_33cd8c2f',
        columns: ['provider', 'eventType'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Refund',
        foreignKey: {
          name: 'Refund_providerPurchaseId_fkey',
          columns: ['providerPurchaseId'],
          references: { schema: 'public', table: 'ProviderPurchase', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
