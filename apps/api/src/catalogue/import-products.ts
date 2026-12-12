import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { db } from '../prisma/db.js';

type ProviderProduct = {
  productCode: string;
  productName: string;
  productType: string;
  countryCodeList: string[];
  mccList?: string[];
  netPrice: number | string;

  periodType?: number;
  usagePeriod?: number;
  validityPeriod?: number;

  dataLimited: string;
  dataTotal?: number | string;
  dataUnit?: string;

  highSpeed?: string;
  limitSpeed?: string;

  activeType: string;
  ruleDesc?: string;
  cardType?: string;
  lastModifiedTime?: string;
};

type ProviderResponse = {
  code: string;
  msg: string;
  data: {
    total: number;
    list: ProviderProduct[];
  };
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const productsPath = path.resolve(
  __dirname,
  '../../../../data/provider-products.json',
);

async function main() {
  console.log('📦 Loading provider catalogue...');

  // ------------------------------------------------------------
  // 1. Read provider-products.json
  // ------------------------------------------------------------

  const raw = await readFile(productsPath, 'utf-8');
  const response = JSON.parse(raw) as ProviderResponse;

  // ------------------------------------------------------------
  // 2. Validate provider response
  // ------------------------------------------------------------

  if (response.code !== '0000') {
    throw new Error(
      `Provider catalogue returned code ${response.code}: ${response.msg}`,
    );
  }

  const products = response.data.list;

  console.log(`Found ${products.length} products.`);

  if (products.length !== response.data.total) {
    throw new Error(
      `Catalogue count mismatch: response says ${response.data.total}, ` +
        `but file contains ${products.length}`,
    );
  }

  // ------------------------------------------------------------
  // 3. Validate every product
  // ------------------------------------------------------------

  const productCodes = new Set<string>();

  for (const product of products) {
    if (!product.productCode) {
      throw new Error('Product is missing productCode');
    }

    if (productCodes.has(product.productCode)) {
      throw new Error(
        `Duplicate productCode found: ${product.productCode}`,
      );
    }

    productCodes.add(product.productCode);

    if (!product.productName) {
      throw new Error(
        `Product ${product.productCode} is missing productName`,
      );
    }

    if (!product.productType) {
      throw new Error(
        `Product ${product.productCode} is missing productType`,
      );
    }

    if (!Array.isArray(product.countryCodeList)) {
      throw new Error(
        `Product ${product.productCode} has invalid countryCodeList`,
      );
    }

    if (
      product.netPrice === undefined ||
      product.netPrice === null
    ) {
      throw new Error(
        `Product ${product.productCode} is missing netPrice`,
      );
    }

    if (!product.activeType) {
      throw new Error(
        `Product ${product.productCode} is missing activeType`,
      );
    }
  }

  console.log('✓ Catalogue validation passed.');

  // ------------------------------------------------------------
  // 4. Import products
  //
  // productCode is the primary key.
  //
  // If the product already exists:
  //   → update it
  //
  // If it doesn't exist:
  //   → create it
  //
  // This makes the importer safe to run repeatedly.
  // ------------------------------------------------------------

  let created = 0;
  let updated = 0;

  for (const product of products) {
    const productData = {
      productCode: product.productCode,
      productName: product.productName,
      productType: product.productType,

      countryCodeList: product.countryCodeList,
      mccList: product.mccList ?? null,

      netPrice: String(product.netPrice),

      periodType: product.periodType ?? null,
      usagePeriod: product.usagePeriod ?? null,
      validityPeriod: product.validityPeriod ?? null,

      dataLimited: product.dataLimited,

      dataTotal:
        product.dataTotal !== undefined
          ? String(product.dataTotal)
          : null,

      dataUnit: product.dataUnit ?? null,

      highSpeed: product.highSpeed ?? null,
      limitSpeed: product.limitSpeed ?? null,

      activeType: product.activeType,
      ruleDesc: product.ruleDesc ?? null,
      cardType: product.cardType ?? null,

      lastModifiedTime: product.lastModifiedTime
        ? new Date(product.lastModifiedTime)
        : null,
    };

    // Check whether this product already exists.
    const existing =
      await db.orm.public.ProviderProduct
        .where({
          productCode: product.productCode,
        })
        .first();

    if (existing) {
      await db.orm.public.ProviderProduct
        .where({
          productCode: product.productCode,
        })
        .update(productData);

      updated++;
    } else {
      await db.orm.public.ProviderProduct.create(productData);

      created++;
    }

    const processed = created + updated;

    if (processed % 50 === 0 || processed === products.length) {
      console.log(
        `Processed ${processed}/${products.length}`,
      );
    }
  }

  // ------------------------------------------------------------
  // 5. Final summary
  // ------------------------------------------------------------

  console.log('');
  console.log('🎉 Catalogue import complete.');
  console.log(`Total processed: ${products.length}`);
  console.log(`Created: ${created}`);
  console.log(`Updated: ${updated}`);
}

main()
  .catch((error) => {
    console.error('');
    console.error('❌ Catalogue import failed.');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.close();
  });