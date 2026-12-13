import { Test, TestingModule } from '@nestjs/testing';
import { CatalogueService } from './catalogue.service';
import { PrismaService } from '../prisma/prisma.service';

describe('CatalogueService', () => {
  let service: CatalogueService;

  beforeEach(async () => {
    const prismaMock = {
      client: {},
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
});