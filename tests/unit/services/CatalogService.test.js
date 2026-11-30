const CatalogService = require('../../../src/services/CatalogService');
const { NotFoundError } = require('../../../src/errors');

function fakeProducts({ items = [], total = 0, product = null } = {}) {
  return {
    listActive: jest.fn(async () => ({ items, total })),
    findActiveById: jest.fn(async () => product),
  };
}

describe('CatalogService', () => {
  test('pede ao repositório a página certa (8 por página)', async () => {
    const products = fakeProducts({ total: 20 });
    await new CatalogService({ products }).list({ search: 'pix', format: 'guia', page: 3 });
    expect(products.listActive).toHaveBeenCalledWith({
      search: 'pix',
      format: 'guia',
      limit: 8,
      offset: 16,
    });
  });

  test('calcula a paginação: total de páginas, anterior e próxima', async () => {
    const service = new CatalogService({ products: fakeProducts({ total: 11 }) });
    await expect(service.list({ page: 1 })).resolves.toMatchObject({
      pagination: { page: 1, totalPages: 2, total: 11, hasPrevious: false, hasNext: true },
    });
    await expect(service.list({ page: 2 })).resolves.toMatchObject({
      pagination: { page: 2, totalPages: 2, hasPrevious: true, hasNext: false },
    });
  });

  test('catálogo vazio tem 1 página e nenhuma navegação', async () => {
    const service = new CatalogService({ products: fakeProducts({ total: 0 }) });
    await expect(service.list({ page: 1 })).resolves.toMatchObject({
      items: [],
      pagination: { page: 1, totalPages: 1, hasPrevious: false, hasNext: false },
    });
  });

  test('getProduct devolve o produto ativo', async () => {
    const product = { id: 'p1', title: 'Pix sem Mistério' };
    const service = new CatalogService({ products: fakeProducts({ product }) });
    await expect(service.getProduct('p1')).resolves.toBe(product);
  });

  test('getProduct de produto inexistente ou inativo lança NotFoundError', async () => {
    const service = new CatalogService({ products: fakeProducts({ product: null }) });
    await expect(service.getProduct('p1')).rejects.toBeInstanceOf(NotFoundError);
  });
});
