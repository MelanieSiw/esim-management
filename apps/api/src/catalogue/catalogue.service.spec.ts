import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { CatalogueService } from './catalogue.service';
import { PrismaService } from '../prisma/prisma.service';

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

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CatalogueService,
        {
          provide: PrismaService,
          useValue: prismaMock,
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
        service.updatePrice('listing-1', 'variation-1', 0),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a negative price', async () => {
      await expect(
        service.updatePrice('listing-1', 'variation-1', -10),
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

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          CatalogueService,
          {
            provide: PrismaService,
            useValue: prismaMock,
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

    it('should accept a valid Shopee price override and mark it as pending sync', async () => {
      const updateMock = jest
        .fn<() => Promise<{
          id: string;
          priceOverride: string;
          sellingPrice: string;
          priceSyncStatus: string;
          priceSyncedAt: null;
          priceSyncError: null;
        }>>()
        .mockResolvedValue({
          id: 'variation-3',
          priceOverride: '70.00',
          sellingPrice: '70.00',
          priceSyncStatus: 'PENDING',
          priceSyncedAt: null,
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

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          CatalogueService,
          {
            provide: PrismaService,
            useValue: prismaMock,
          },
        ],
      }).compile();

      const testService =
        module.get<CatalogueService>(CatalogueService);

      const result = await testService.updatePrice(
        'listing-1',
        'variation-3',
        70,
      );

      expect(updateMock).toHaveBeenCalledWith({
        priceOverride: '70.00',
        sellingPrice: '70.00',
        priceSyncStatus: 'PENDING',
        priceSyncedAt: null,
        priceSyncError: null,
      });

      expect(result).toEqual({
        id: 'variation-3',
        priceOverride: '70.00',
        sellingPrice: '70.00',
        priceSyncStatus: 'PENDING',
        priceSyncedAt: null,
        priceSyncError: null,
      });
    });

    it('should reject when the listing does not exist', async () => {
      const listingWhere = jest.fn(
        (_filter: Record<string, unknown>) => ({
          include: jest.fn(() => ({
            first: jest.fn<() => Promise<null>>().mockResolvedValue(null),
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

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          CatalogueService,
          {
            provide: PrismaService,
            useValue: prismaMock,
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
        (_filter: Record<string, unknown>) => ({
          first: jest.fn<() => Promise<null>>().mockResolvedValue(null),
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

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          CatalogueService,
          {
            provide: PrismaService,
            useValue: prismaMock,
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