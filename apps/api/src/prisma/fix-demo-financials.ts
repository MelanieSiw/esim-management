import { db } from './db.js';

const refund = await db.orm.public.Refund
  .where({
    source: 'WEBSITE',
  })
  .first();

if (refund) {
  await db.orm.public.Refund
    .where({ id: refund.id })
    .update({
      status: 'COMPLETED',
      refundedAt: new Date(),
    });

  console.log(`Updated refund ${refund.id} → COMPLETED`);
}

const credit = await db.orm.public.ProviderCredit
  .where({
    reference: 'DEMO-SHP-2001-CREDIT',
  })
  .first();

if (credit) {
  await db.orm.public.ProviderCredit
    .where({ id: credit.id })
    .update({
      status: 'RECORDED',
      creditedAt: new Date(),
    });

  console.log(`Updated provider credit ${credit.id} → RECORDED`);
}

console.log('Demo financial records fixed.');