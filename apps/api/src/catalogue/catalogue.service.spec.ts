import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { jest } from '@jest/globals';

import { CatalogueService } from './catalogue.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MarketplaceService } from '../marketplace/marketplace.service.js';
import { SettingsService } from "../settings/settings.service.js";

describe('CatalogueService', () => {
  let service: CatalogueService;

  beforeEach(async () => {
    const prismaMock = {
      client: {
        orm: {
          public: {
            Listing: {
              where: jest.fn(),
            },
            ListingVariation: {
              where: jest.fn(),
            },
          },
        },
      },
    };

    const marketplaceService = {
      updatePrice: jest.fn(),
    };

    const module = await Test.createTestingModule({
      providers: [
        CatalogueService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
        {
          provide: MarketplaceService,
          useValue: marketplaceService,
        },
        {
          provide: SettingsService,
          useValue: {
            getSetting: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<CatalogueService>(CatalogueService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('updatePrice', () => {
    it('should reject a non-positive price', async () => {
      await expect(
        service.updatePrice(
          'listing-1',
          'variation-1',
          0,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a negative price', async () => {
      await expect(
        service.updatePrice(
          'listing-1',
          'variation-1',
          -10,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a Shopee price override above the 7x price ratio', async () => {
      const listingWhere = jest.fn(
        (_filter: Record<string, unknown>) => ({
          include: jest.fn(() => ({
            first: jest
              .fn<
                () => Promise<{
                  id: string;
                  channel: {
                    name: string;
                    maxPriceRatio: string;
                  };
                }>
              >()
              .mockResolvedValue({
                id: 'listing-1',
                channel: {
                  name: 'Shopee Malaysia',
                  maxPriceRatio: '7.0000',
                },
              }),
          })),
        }),
      );

      const variationWhere = jest.fn(
        (filter: Record<string, unknown>) => {
          if (filter.id === 'variation-3') {
            return {
              first: jest
                .fn<
                  () => Promise<{
                    id: string;
                    listingId: string;
                    priceOverride: string | null;
                    sellingPrice: string;
                  }>
                >()
                .mockResolvedValue({
                  id: 'variation-3',
                  listingId: 'listing-1',
                  priceOverride: null,
                  sellingPrice: '20.00',
                }),
            };
          }

          return {
            all: jest
              .fn<
                () => Promise<
                  Array<{
                    id: string;
                    priceOverride: string | null;
                    sellingPrice: string;
                  }>
                >
              >()
              .mockResolvedValue([
                {
                  id: 'variation-1',
                  priceOverride: null,
                  sellingPrice: '10.00',
                },
                {
                  id: 'variation-2',
                  priceOverride: null,
                  sellingPrice: '12.00',
                },
                {
                  id: 'variation-3',
                  priceOverride: null,
                  sellingPrice: '20.00',
                },
              ]),
          };
        },
      );

      const prismaMock = {
        client: {
          orm: {
            public: {
              Listing: {
                where: listingWhere,
              },
              ListingVariation: {
                where: variationWhere,
              },
            },
          },
        },
      };

      const module: TestingModule =
        await Test.createTestingModule({
          providers: [
            CatalogueService,
            {
              provide: PrismaService,
              useValue: prismaMock,
            },
            {
              provide: MarketplaceService,
              useValue: {
                updatePrice: jest.fn(),
              },
            },
            {
              provide: SettingsService,
              useValue: {
                getSetting: jest.fn(),
              },
            },
          ],
        }).compile();

      const testService =
        module.get<CatalogueService>(CatalogueService);

      await expect(
        testService.updatePrice(
          'listing-1',
          'variation-3',
          71,
        ),
      ).rejects.toThrow(
        'Price override violates Shopee Malaysia price ratio limit.',
      );
    });

    it('should sync a valid Shopee price override successfully', async () => {
      const updateMock = jest
        .fn<
          () => Promise<{
            id: string;
            priceOverride: string;
            sellingPrice: string;
            priceSyncStatus: string;
            priceSyncedAt: Date | null;
            priceSyncError: string | null;
          }>
        >()
        .mockResolvedValueOnce({
          id: 'variation-3',
          priceOverride: '70.00',
          sellingPrice: '70.00',
          priceSyncStatus: 'PENDING',
          priceSyncedAt: null,
          priceSyncError: null,
        })
        .mockResolvedValueOnce({
          id: 'variation-3',
          priceOverride: '70.00',
          sellingPrice: '70.00',
          priceSyncStatus: 'SYNCED',
          priceSyncedAt: new Date(),
          priceSyncError: null,
        });

      const listingWhere = jest.fn(
        (_filter: Record<string, unknown>) => ({
          include: jest.fn(() => ({
            first: jest
              .fn<
                () => Promise<{
                  id: string;
                  channel: {
                    code: string;
                    name: string;
                    maxPriceRatio: string;
                  };
                }>
              >()
              .mockResolvedValue({
                id: 'listing-1',
                channel: {
                  code: 'SHOPEE_MY',
                  name: 'Shopee Malaysia',
                  maxPriceRatio: '7.0000',
                },
              }),
          })),
        }),
      );

      const variationWhere = jest.fn(
        (filter: Record<string, unknown>) => {
          if (filter.id === 'variation-3') {
            return {
              first: jest
                .fn<
                  () => Promise<{
                    id: string;
                    listingId: string;
                    priceOverride: string | null;
                    sellingPrice: string;
                    channelSku: string | null;
                    sku: string;
                  }>
                >()
                .mockResolvedValue({
                  id: 'variation-3',
                  listingId: 'listing-1',
                  priceOverride: null,
                  sellingPrice: '20.00',
                  channelSku: 'SHOPEE-SKU-3',
                  sku: 'SKU-3',
                }),
              update: updateMock,
            };
          }

          return {
            all: jest
              .fn<
                () => Promise<
                  Array<{
                    id: string;
                    priceOverride: string | null;
                    sellingPrice: string;
                  }>
                >
              >()
              .mockResolvedValue([
                {
                  id: 'variation-1',
                  priceOverride: null,
                  sellingPrice: '10.00',
                },
                {
                  id: 'variation-2',
                  priceOverride: null,
                  sellingPrice: '12.00',
                },
                {
                  id: 'variation-3',
                  priceOverride: null,
                  sellingPrice: '20.00',
                },
              ]),
          };
        },
      );

      const marketplaceUpdatePrice = jest
        .fn<
          () => Promise<{
            success: boolean;
            externalReference?: string;
          }>
        >()
        .mockResolvedValue({
          success: true,
          externalReference: 'shopee-request-123',
        });

      const marketplaceService = {
        updatePrice: marketplaceUpdatePrice,
      };

      const prismaMock = {
        client: {
          orm: {
            public: {
              Listing: {
                where: listingWhere,
              },
              ListingVariation: {
                where: variationWhere,
              },
            },
          },
        },
      };

      const module: TestingModule =
        await Test.createTestingModule({
          providers: [
            CatalogueService,
            {
              provide: PrismaService,
              useValue: prismaMock,
            },
            {
              provide: MarketplaceService,
              useValue: marketplaceService,
            },
            {
              provide: SettingsService,
              useValue: {
                getSetting: jest.fn(),
              },
            },
          ],
        }).compile();

      const testService =
        module.get<CatalogueService>(CatalogueService);

      await testService.updatePrice(
        'listing-1',
        'variation-3',
        70,
      );

      expect(updateMock).toHaveBeenNthCalledWith(1, {
        priceOverride: '70.00',
        sellingPrice: '70.00',
        priceSyncStatus: 'PENDING',
        priceSyncedAt: null,
        priceSyncError: null,
      });

      expect(
        marketplaceUpdatePrice,
      ).toHaveBeenCalledWith(
        'SHOPEE_MY',
        {
          listingId: 'listing-1',
          variationId: 'variation-3',
          channelSku: 'SHOPEE-SKU-3',
          price: '70.00',
          currency: 'MYR',
        },
      );

      expect(
        updateMock,
      ).toHaveBeenNthCalledWith(2, {
        priceSyncStatus: 'SYNCED',
        priceSyncedAt: expect.any(Date),
        priceSyncError: null,
      });
    });

    it('should mark the price sync as failed when the marketplace returns a failure', async () => {
      const updateMock = jest
        .fn<
          () => Promise<{
            id: string;
            priceOverride: string;
            sellingPrice: string;
            priceSyncStatus: string;
            priceSyncedAt: Date | null;
            priceSyncError: string | null;
          }>
        >()
        .mockResolvedValueOnce({
          id: 'variation-3',
          priceOverride: '70.00',
          sellingPrice: '70.00',
          priceSyncStatus: 'PENDING',
          priceSyncedAt: null,
          priceSyncError: null,
        })
        .mockResolvedValueOnce({
          id: 'variation-3',
          priceOverride: '70.00',
          sellingPrice: '70.00',
          priceSyncStatus: 'FAILED',
          priceSyncedAt: null,
          priceSyncError: 'Shopee API unavailable.',
        });

      const listingWhere = jest.fn(
        (_filter: Record<string, unknown>) => ({
          include: jest.fn(() => ({
            first: jest
              .fn<
                () => Promise<{
                  id: string;
                  channel: {
                    code: string;
                    name: string;
                    maxPriceRatio: string;
                  };
                }>
              >()
              .mockResolvedValue({
                id: 'listing-1',
                channel: {
                  code: 'SHOPEE_MY',
                  name: 'Shopee Malaysia',
                  maxPriceRatio: '7.0000',
                },
              }),
          })),
        }),
      );

      const variationWhere = jest.fn(
        (filter: Record<string, unknown>) => {
          if (filter.id === 'variation-3') {
            return {
              first: jest
                .fn<
                  () => Promise<{
                    id: string;
                    listingId: string;
                    priceOverride: string | null;
                    sellingPrice: string;
                    channelSku: string | null;
                    sku: string;
                  }>
                >()
                .mockResolvedValue({
                  id: 'variation-3',
                  listingId: 'listing-1',
                  priceOverride: null,
                  sellingPrice: '20.00',
                  channelSku: 'SHOPEE-SKU-3',
                  sku: 'SKU-3',
                }),
              update: updateMock,
            };
          }

          return {
            all: jest
              .fn<
                () => Promise<
                  Array<{
                    id: string;
                    priceOverride: string | null;
                    sellingPrice: string;
                  }>
                >
              >()
              .mockResolvedValue([
                {
                  id: 'variation-1',
                  priceOverride: null,
                  sellingPrice: '10.00',
                },
                {
                  id: 'variation-2',
                  priceOverride: null,
                  sellingPrice: '12.00',
                },
                {
                  id: 'variation-3',
                  priceOverride: null,
                  sellingPrice: '20.00',
                },
              ]),
          };
        },
      );

      const marketplaceService = {
        updatePrice: jest
          .fn<
            () => Promise<{
              success: boolean;
              errorMessage?: string;
            }>
          >()
          .mockResolvedValue({
            success: false,
            errorMessage: 'Shopee API unavailable.',
          }),
      };

      const prismaMock = {
        client: {
          orm: {
            public: {
              Listing: {
                where: listingWhere,
              },
              ListingVariation: {
                where: variationWhere,
              },
            },
          },
        },
      };

      const module: TestingModule =
        await Test.createTestingModule({
          providers: [
            CatalogueService,
            {
              provide: PrismaService,
              useValue: prismaMock,
            },
            {
              provide: MarketplaceService,
              useValue: marketplaceService,
            },
            {
              provide: SettingsService,
              useValue: {
                getSetting: jest.fn(),
              },
            },
          ],
        }).compile();

      const testService =
        module.get<CatalogueService>(CatalogueService);

      await testService.updatePrice(
        'listing-1',
        'variation-3',
        70,
      );

      expect(
        marketplaceService.updatePrice,
      ).toHaveBeenCalled();

      expect(
        updateMock,
      ).toHaveBeenNthCalledWith(2, {
        priceSyncStatus: 'FAILED',
        priceSyncError: 'Shopee API unavailable.',
      });
    });

    it('should mark a website price override as synced without calling a marketplace', async () => {
      const updateMock = jest
        .fn<
          () => Promise<{
            id: string;
            priceOverride: string;
            sellingPrice: string;
            priceSyncStatus: string;
            priceSyncedAt: Date | null;
            priceSyncError: string | null;
          }>
        >()
        .mockResolvedValueOnce({
          id: 'variation-1',
          priceOverride: '25.00',
          sellingPrice: '25.00',
          priceSyncStatus: 'PENDING',
          priceSyncedAt: null,
          priceSyncError: null,
        })
        .mockResolvedValueOnce({
          id: 'variation-1',
          priceOverride: '25.00',
          sellingPrice: '25.00',
          priceSyncStatus: 'SYNCED',
          priceSyncedAt: new Date(),
          priceSyncError: null,
        });

      const listingWhere = jest.fn(
        (_filter: Record<string, unknown>) => ({
          include: jest.fn(() => ({
            first: jest
              .fn<
                () => Promise<{
                  id: string;
                  channel: {
                    code: string;
                    name: string;
                    maxPriceRatio: string | null;
                  };
                }>
              >()
              .mockResolvedValue({
                id: 'listing-1',
                channel: {
                  code: 'WEBSITE',
                  name: 'Website',
                  maxPriceRatio: null,
                },
              }),
          })),
        }),
      );

      const variationWhere = jest.fn(
        (filter: Record<string, unknown>) => {
          if (filter.id === 'variation-1') {
            return {
              first: jest
                .fn<
                  () => Promise<{
                    id: string;
                    listingId: string;
                    priceOverride: string | null;
                    sellingPrice: string;
                    channelSku: string | null;
                    sku: string;
                  }>
                >()
                .mockResolvedValue({
                  id: 'variation-1',
                  listingId: 'listing-1',
                  priceOverride: null,
                  sellingPrice: '20.00',
                  channelSku: null,
                  sku: 'SKU-1',
                }),
              update: updateMock,
            };
          }

          return {
            all: jest
              .fn<
                () => Promise<
                  Array<{
                    id: string;
                    priceOverride: string | null;
                    sellingPrice: string;
                  }>
                >
              >()
              .mockResolvedValue([
                {
                  id: 'variation-1',
                  priceOverride: null,
                  sellingPrice: '20.00',
                },
              ]),
          };
        },
      );

      const marketplaceService = {
        updatePrice: jest.fn(),
      };

      const prismaMock = {
        client: {
          orm: {
            public: {
              Listing: {
                where: listingWhere,
              },
              ListingVariation: {
                where: variationWhere,
              },
            },
          },
        },
      };

      const module: TestingModule =
        await Test.createTestingModule({
          providers: [
            CatalogueService,
            {
              provide: PrismaService,
              useValue: prismaMock,
            },
            {
              provide: MarketplaceService,
              useValue: marketplaceService,
            },
            {
              provide: SettingsService,
              useValue: {
                getSetting: jest.fn(),
              },
            },
          ],
        }).compile();

      const testService =
        module.get<CatalogueService>(CatalogueService);

      await testService.updatePrice(
        'listing-1',
        'variation-1',
        25,
      );

      expect(
        marketplaceService.updatePrice,
      ).not.toHaveBeenCalled();

      expect(
        updateMock,
      ).toHaveBeenNthCalledWith(2, {
        priceSyncStatus: 'SYNCED',
        priceSyncedAt: expect.any(Date),
        priceSyncError: null,
      });
    });

    it('should reject when the listing does not exist', async () => {
      const listingWhere = jest.fn(
        (_filter: Record<string, unknown>) => ({
          include: jest.fn(() => ({
            first: jest
              .fn<() => Promise<null>>()
              .mockResolvedValue(null),
          })),
        }),
      );

      const prismaMock = {
        client: {
          orm: {
            public: {
              Listing: {
                where: listingWhere,
              },
              ListingVariation: {
                where: jest.fn(),
              },
            },
          },
        },
      };

      const module: TestingModule =
        await Test.createTestingModule({
          providers: [
            CatalogueService,
            {
              provide: PrismaService,
              useValue: prismaMock,
            },
            {
              provide: MarketplaceService,
              useValue: {
                updatePrice: jest.fn(),
              },
            },
            {
              provide: SettingsService,
              useValue: {
                getSetting: jest.fn(),
              },
            },
          ],
        }).compile();

      const testService =
        module.get<CatalogueService>(CatalogueService);

      await expect(
        testService.updatePrice(
          'missing-listing',
          'variation-1',
          50,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject when the variation does not exist', async () => {
      const listingWhere = jest.fn(
        (_filter: Record<string, unknown>) => ({
          include: jest.fn(() => ({
            first: jest
              .fn<
                () => Promise<{
                  id: string;
                  channel: {
                    code: string;
                    name: string;
                    maxPriceRatio: string;
                  };
                }>
              >()
              .mockResolvedValue({
                id: 'listing-1',
                channel: {
                  code: 'SHOPEE_MY',
                  name: 'Shopee Malaysia',
                  maxPriceRatio: '7.0000',
                },
              }),
          })),
        }),
      );

      const variationWhere = jest.fn(
        (_filter: Record<string, unknown>) => ({
          first: jest
            .fn<() => Promise<null>>()
            .mockResolvedValue(null),
        }),
      );

      const prismaMock = {
        client: {
          orm: {
            public: {
              Listing: {
                where: listingWhere,
              },
              ListingVariation: {
                where: variationWhere,
              },
            },
          },
        },
      };

      const module: TestingModule =
        await Test.createTestingModule({
          providers: [
            CatalogueService,
            {
              provide: PrismaService,
              useValue: prismaMock,
            },
            {
              provide: MarketplaceService,
              useValue: {
                updatePrice: jest.fn(),
              },
            },
            {
              provide: SettingsService,
              useValue: {
                getSetting: jest.fn(),
              },
            },
          ],
        }).compile();

      const testService =
        module.get<CatalogueService>(CatalogueService);

      await expect(
        testService.updatePrice(
          'listing-1',
          'missing-variation',
          50,
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });
});