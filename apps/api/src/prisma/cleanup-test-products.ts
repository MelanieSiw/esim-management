import 'dotenv/config';
import { db } from './db.js';

const products = await db.orm.public.ProviderProduct.all();

const testProducts = products.filter(
  (product) =>
    product.productCode.startsWith('TEST-') ||
    product.productCode.startsWith('E2E-PRODUCT-'),
);

console.log(`Found ${testProducts.length} test products.`);

for (const product of testProducts) {
  await db.orm.public.ProviderProduct
    .where({ productCode: product.productCode })
    .delete();
}

const remaining = await db.orm.public.ProviderProduct.all();

console.log(`Deleted: ${testProducts.length}`);
console.log(`Remaining products: ${remaining.length}`);
