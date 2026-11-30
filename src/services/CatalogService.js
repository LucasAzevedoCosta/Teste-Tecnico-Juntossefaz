const { NotFoundError } = require('../errors');

const PAGE_SIZE = 8;

class CatalogService {
  /** @param {{ products: import('../repositories/ProductsRepository') }} deps */
  constructor({ products }) {
    this.products = products;
  }

  async list({ search, format, page = 1 }) {
    const { items, total } = await this.products.listActive({
      search,
      format,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    return {
      items,
      pagination: {
        page,
        totalPages,
        total,
        hasPrevious: page > 1 && page <= totalPages,
        hasNext: page < totalPages,
      },
    };
  }

  async getProduct(id) {
    const product = await this.products.findActiveById(id);
    if (!product) throw new NotFoundError('E-book não encontrado.');
    return product;
  }
}

module.exports = CatalogService;
