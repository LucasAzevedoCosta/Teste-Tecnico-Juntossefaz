// Lê a URL, valida com zod, chama o CatalogService e escolhe a view. Nada de SQL aqui.
const { catalogQuery, productParams, FORMATS, FORMAT_LABELS } = require('../validators/catalog');
const { NotFoundError } = require('../errors');

/** Link de outra página mantendo busca e filtro. URLSearchParams codifica os valores. */
function pageLink({ q, formato }, page) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (formato) params.set('formato', formato);
  params.set('pagina', String(page));
  return `/catalogo?${params.toString()}`;
}

function catalogController({ catalog }) {
  return {
    async index(req, res) {
      const filters = catalogQuery.parse(req.query);
      const { items, pagination } = await catalog.list({
        search: filters.q,
        format: filters.formato,
        page: filters.pagina,
      });
      res.render('pages/catalogo', {
        title: 'Catálogo',
        products: items,
        filters,
        formats: FORMATS.map((id) => ({ id, label: FORMAT_LABELS[id] })),
        formatLabels: FORMAT_LABELS,
        pagination: {
          ...pagination,
          previousUrl: pagination.hasPrevious ? pageLink(filters, pagination.page - 1) : null,
          nextUrl: pagination.hasNext ? pageLink(filters, pagination.page + 1) : null,
        },
      });
    },

    async show(req, res) {
      const params = productParams.safeParse(req.params);
      if (!params.success) throw new NotFoundError('E-book não encontrado.');
      const product = await catalog.getProduct(params.data.id);
      res.render('pages/produto', { title: product.title, product, formatLabels: FORMAT_LABELS });
    },
  };
}

module.exports = { catalogController };
