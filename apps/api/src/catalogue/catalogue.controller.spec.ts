import { Test, TestingModule } from '@nestjs/testing';
import { CatalogueController } from './catalogue.controller';
import { CatalogueService } from './catalogue.service';
import { jest } from '@jest/globals';

describe('CatalogueController', () => {
  let controller: CatalogueController;

  beforeEach(async () => {
    const catalogueServiceMock = {
      sync: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CatalogueController],
      providers: [
        {
          provide: CatalogueService,
          useValue: catalogueServiceMock,
        },
      ],
    }).compile();

    controller = module.get<CatalogueController>(CatalogueController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});