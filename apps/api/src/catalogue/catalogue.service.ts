import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  buildListings,
  type Channel as GroupingChannel,
  type GeneratedListing,
  type ProviderProduct as GroupingProduct,
} from '../listings/grouping.js';
import { DEFAULT_PRICING } from '../listings/pricing.js';
import { MarketplaceService } from '../marketplace/marketplace.service.js';
import { SettingsService } from '../settings/settings.service.js';

type DatabaseChannelCode = 'WEBSITE' | 'SHOPEE_MY' | 'LAZADA_MY';
type SyncChannel = {
  groupingChannel: GroupingChannel;
  databaseCode: DatabaseChannelCode;
  name: string;
};

const DATABASE_CHANNEL_RULES = {
  WEBSITE: {
    maxSkuCount: null,
    maxVariationTiers: 2,
    maxPriceRatio: null,
  },
  SHOPEE_MY: {
    maxSkuCount: 50,
    maxVariationTiers: 2,
    maxPriceRatio: '7.0000',
  },
  LAZADA_MY: {
    maxSkuCount: 60,
    maxVariationTiers: 2,
    maxPriceRatio: null,
  },
} as const;

const SYNC_CHANNELS: SyncChannel[] = [
  {
    groupingChannel: 'WEBSITE',
    databaseCode: 'WEBSITE',
    name: 'Website',
  },
  {
    groupingChannel: 'SHOPEE',
    databaseCode: 'SHOPEE_MY',
    name: 'Shopee Malaysia',
  },
  {
    groupingChannel: 'LAZADA',
    databaseCode: 'LAZADA_MY',
    name: 'Lazada Malaysia',
  },
];

@Injectable()
export class CatalogueService {
  constructor(private readonly prisma: PrismaService, private readonly marketplaceService: MarketplaceService, private readonly settingsService: SettingsService,) {}

  async list(channelCode?: string) {
    const db = this.prisma.client;

    const channels = await db.orm.public.Channel.all();

    const normalizedChannel = channelCode?.trim().toUpperCase();

    const selectedChannels = normalizedChannel
        ? channels.filter((channel) => channel.code === normalizedChannel)
        : channels;

    const listings = [];

    for (const channel of selectedChannels) {
        const channelListings = await db.orm.public.Listing
        .where({ channelId: channel.id })
        .include('variations')
        .all();

        for (const listing of channelListings) {
        const variations = listing.variations ?? [];

        listings.push({
            id: listing.id,
            channel: channel.code,
            channelName: channel.name,
            title: listing.title,
            destination: listing.destination,
            productType: listing.productType,
            tier1Name: listing.tier1Name,
            tier2Name: listing.tier2Name,
            skuCount: listing.skuCount,
            variationTierCount: listing.variationTierCount,
            lowestPrice: listing.lowestPrice,
            highestPrice: listing.highestPrice,
            priceRatio: listing.priceRatio,
            status: listing.status,
            channelListingId: listing.channelListingId,
            maxSkuCount: channel.maxSkuCount,
            maxVariationTiers: channel.maxVariationTiers,
            maxPriceRatio: channel.maxPriceRatio,
            variations: variations.map((variation) => ({
            id: variation.id,
            productCode: variation.productCode,
            sku: variation.sku,
            displayName: variation.displayName,
            basePrice: variation.basePrice,
            sellingPrice: variation.sellingPrice,
            priceOverride: variation.priceOverride,
            effectivePrice:
                variation.priceOverride ?? variation.sellingPrice,
            priceSyncStatus: variation.priceSyncStatus,
            priceSyncedAt: variation.priceSyncedAt,
            priceSyncError: variation.priceSyncError,
            channelSku: variation.channelSku,
            variationTier1: variation.variationTier1,
            variationTier2: variation.variationTier2,
            isActive: variation.isActive,
            })),
        });
        }
    }

    return listings;
    }

  async sync() {
    const db = this.prisma.client;

    const products = await db.orm.public.ProviderProduct.all();

    if (products.length === 0) {
      throw new Error(
        'Provider catalogue is empty. Import provider products before syncing listings.',
      );
    }

    const groupingProducts: GroupingProduct[] = products.map((product) => ({
      productCode: product.productCode,
      productName: product.productName,
      productType: product.productType as GroupingProduct['productType'],
      countryCodeList: Array.isArray(product.countryCodeList)
        ? (product.countryCodeList as string[])
        : [],
      netPrice: product.netPrice,

      usagePeriod: product.usagePeriod,
      validityPeriod: product.validityPeriod,

      dataLimited: product.dataLimited,

      dataTotal: product.dataTotal,
      dataUnit: product.dataUnit,

      highSpeed: product.highSpeed,

      activeType: product.activeType,
    }));

    const summary = {
      providerProducts: groupingProducts.length,
      channels: [] as Array<{
        channel: string;
        listings: number;
        variations: number;
      }>,
    };

    for (const channel of SYNC_CHANNELS) {
      const pricing = await this.settingsService.getPricing();
      const generatedListings = buildListings(
        groupingProducts,
        channel.groupingChannel,
        {
          multiplier: Number(pricing.markup),
          usdToMyr: Number(pricing.usdToMyr),
          ratioSafetyMargin:
            channel.groupingChannel === 'SHOPEE' ? 0.5 : 0,
        },
      );

      const channelRecord = await db.orm.public.Channel.upsert({
        create: {
          code: channel.databaseCode,
          name: channel.name,
          maxSkuCount:
            DATABASE_CHANNEL_RULES[channel.databaseCode].maxSkuCount,
          maxVariationTiers:
            DATABASE_CHANNEL_RULES[channel.databaseCode].maxVariationTiers,
          maxPriceRatio:
            DATABASE_CHANNEL_RULES[channel.databaseCode].maxPriceRatio,
        },
        update: {
          name: channel.name,
          maxSkuCount:
            DATABASE_CHANNEL_RULES[channel.databaseCode].maxSkuCount,
          maxVariationTiers:
            DATABASE_CHANNEL_RULES[channel.databaseCode].maxVariationTiers,
          maxPriceRatio:
            DATABASE_CHANNEL_RULES[channel.databaseCode].maxPriceRatio,
        },
        conflictOn: {
          code: channel.databaseCode,
        },
      });

      const syncedTitles = new Set<string>();

      for (const generated of generatedListings) {
        syncedTitles.add(generated.title);

        await this.syncListing(channelRecord.id, generated);
      }

      summary.channels.push({
        channel: channel.databaseCode,
        listings: generatedListings.length,
        variations: generatedListings.reduce(
          (total, listing) => total + listing.variations.length,
          0,
        ),
      });
    }

    return summary;
  }

  private async syncListing(
    channelId: string,
    generated: GeneratedListing,
  ) {
    const db = this.prisma.client;

    const listing = await db.orm.public.Listing.upsert({
      create: {
        channelId,
        title: generated.title,
        destination: generated.countryKey,
        productType: generated.productType,
        tier1Name: generated.tier1Name || null,
        tier2Name: generated.tier2Name || null,
        skuCount: generated.variations.length,
        variationTierCount: [
          generated.tier1Name,
          generated.tier2Name,
        ].filter(Boolean).length,
        lowestPrice: generated.minPrice.toFixed(2),
        highestPrice: generated.maxPrice.toFixed(2),
        priceRatio: generated.priceRatio.toFixed(4),
        status: 'DRAFT',
      },
      update: {
        destination: generated.countryKey,
        productType: generated.productType,
        tier1Name: generated.tier1Name || null,
        tier2Name: generated.tier2Name || null,
        skuCount: generated.variations.length,
        variationTierCount: [
          generated.tier1Name,
          generated.tier2Name,
        ].filter(Boolean).length,
        lowestPrice: generated.minPrice.toFixed(2),
        highestPrice: generated.maxPrice.toFixed(2),
        priceRatio: generated.priceRatio.toFixed(4),
      },
      conflictOn: {
        channelId,
        title: generated.title,
      },
    });

    const activeProductCodes = new Set<string>();

    for (const variation of generated.variations) {
      activeProductCodes.add(variation.productCode);

      const existing = await db.orm.public.ListingVariation.where({
        listingId: listing.id,
        productCode: variation.productCode,
      }).first();

      const displayName = `${variation.dataLabel}, ${variation.days} Days`;

      if (existing) {
        const basePrice = variation.price.toFixed(2);

        await db.orm.public.ListingVariation
            .where({ id: existing.id })
            .update({
            displayName,
            basePrice,
            sellingPrice: existing.priceOverride ?? basePrice,
            variationTier1: generated.tier1Name
                ? variation.dataLabel
                : String(variation.days),
            variationTier2:
                generated.tier2Name && generated.tier2Name !== ''
                ? String(variation.days)
                : null,
            isActive: true,
            });
        } else {
        await db.orm.public.ListingVariation.create({
          listingId: listing.id,
          productCode: variation.productCode,
          sku: variation.productCode,
          displayName,
          basePrice: variation.price.toFixed(2),
          sellingPrice: variation.price.toFixed(2),
          priceSyncStatus: 'PENDING',
          variationTier1: generated.tier1Name
            ? variation.dataLabel
            : String(variation.days),
          variationTier2:
            generated.tier2Name && generated.tier2Name !== ''
              ? String(variation.days)
              : null,
          isActive: true,
        });
      }
    }

    const existingVariations = await db.orm.public.ListingVariation
      .where({ listingId: listing.id })
      .all();

    for (const existing of existingVariations) {
      if (!activeProductCodes.has(existing.productCode)) {
        await db.orm.public.ListingVariation
          .where({ id: existing.id })
          .update({
            isActive: false,
          });
      }
    }

    return listing;
  }

  async updatePrice(
    listingId: string,
    variationId: string,
    price: number,
    ) {
    if (!Number.isFinite(price) || price <= 0) {
        throw new BadRequestException(
        'Price must be greater than zero.',
        );
    }

    const db = this.prisma.client;

    const listing = await db.orm.public.Listing
        .where({ id: listingId })
        .include('channel')
        .first();

    if (!listing) {
        throw new NotFoundException(
        `Listing not found: ${listingId}`,
        );
    }

    const variation = await db.orm.public.ListingVariation
        .where({
        id: variationId,
        listingId,
        })
        .first();

    if (!variation) {
        throw new NotFoundException(
        `Listing variation not found: ${variationId}`,
        );
    }

    const existingVariations =
        await db.orm.public.ListingVariation
        .where({ listingId })
        .all();

    const effectivePrices = existingVariations.map((item) => {
        if (item.id === variationId) {
        return price;
        }

        return Number(
        item.priceOverride ?? item.sellingPrice,
        );
    });

    const lowestPrice = Math.min(...effectivePrices);
    const highestPrice = Math.max(...effectivePrices);

    const channel = listing.channel;

    if (channel.maxPriceRatio && lowestPrice > 0) {
        const maxPriceRatio = highestPrice / lowestPrice;

        if (
        maxPriceRatio >
        Number(channel.maxPriceRatio)
        ) {
        throw new BadRequestException(
            `Price override violates ${channel.name} price ratio limit.`,
        );
        }
    }

    const updated = await db.orm.public.ListingVariation
        .where({ id: variationId })
        .update({
        priceOverride: price.toFixed(2),
        sellingPrice: price.toFixed(2),
        priceSyncStatus: 'PENDING',
        priceSyncedAt: null,
        priceSyncError: null,
        });

    if (!updated) {
        throw new NotFoundException(
        `Listing variation not found: ${variationId}`,
        );
    }

    if (channel.code === 'WEBSITE') {
        return db.orm.public.ListingVariation
        .where({ id: variationId })
        .update({
            priceSyncStatus: 'SYNCED',
            priceSyncedAt: new Date(),
            priceSyncError: null,
        });
    }

    if (
        channel.code !== 'SHOPEE_MY' &&
        channel.code !== 'LAZADA_MY'
    ) {
        throw new BadRequestException(
        `Unsupported marketplace channel: ${channel.code}`,
        );
    }

    try {
        const syncResult =
        await this.marketplaceService.updatePrice(
            channel.code,
            {
            listingId,
            variationId,
            channelSku: variation.channelSku ?? variation.sku,
            channelListingId: listing.channelListingId ?? undefined,
            channelVariationId: variation.channelVariationId ?? undefined,
            price: price.toFixed(2),
            currency: 'MYR',
            },
        );

        if (!syncResult.success) {
        return db.orm.public.ListingVariation
            .where({ id: variationId })
            .update({
            priceSyncStatus: 'FAILED',
            priceSyncError:
                syncResult.errorMessage ??
                'Marketplace price synchronization failed.',
            });
        }

        return db.orm.public.ListingVariation
        .where({ id: variationId })
        .update({
            priceSyncStatus: 'SYNCED',
            priceSyncedAt: new Date(),
            priceSyncError: null,
        });
    } catch (error) {
        const message =
        error instanceof Error
            ? error.message
            : 'Marketplace price synchronization failed.';

        return db.orm.public.ListingVariation
        .where({ id: variationId })
        .update({
            priceSyncStatus: 'FAILED',
            priceSyncError: message,
        });
    }
    }
}