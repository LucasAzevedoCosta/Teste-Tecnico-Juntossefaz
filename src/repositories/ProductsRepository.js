// SQL do catálogo. Sempre parametrizado ($1, $2...), nunca texto concatenado (PAG-26).

// $1 = busca no título (ou null), $2 = formato (ou null).
const COUNT_ACTIVE = `
  SELECT count(*)::int AS total
  FROM products
  WHERE active = true
    AND ($1::text IS NULL OR title ILIKE $1 ESCAPE '\\')
    AND ($2::text IS NULL OR format = $2)`;

// Mesmo filtro, mais $3 = limite e $4 = deslocamento da página.
const LIST_ACTIVE = `
  SELECT id, title, author, format, category, description, price_cents, cover_url
  FROM products
  WHERE active = true
    AND ($1::text IS NULL OR title ILIKE $1 ESCAPE '\\')
    AND ($2::text IS NULL OR format = $2)
  ORDER BY title
  LIMIT $3 OFFSET $4`;

const FIND_ACTIVE_BY_ID = `
  SELECT id, title, author, format, category, description, price_cents, cover_url
  FROM products
  WHERE id = $1 AND active = true`;

const FIND_ACTIVE_BY_IDS = `
  SELECT id, title, author, format, category, description, price_cents, cover_url
  FROM products
  WHERE id = ANY($1::uuid[]) AND active = true`;

// Escapa os curingas do LIKE para a busca tratar % e _ como texto comum.
const escapeLike = (text) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

function toProduct(row) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    format: row.format,
    category: row.category,
    description: row.description,
    priceCents: row.price_cents,
    coverUrl: row.cover_url,
  };
}

class ProductsRepository {
  constructor(pool) {
    this.pool = pool;
  }

  /** Produtos ativos, com busca no título e filtro por formato, uma página por vez. */
  async listActive({ search, format, limit, offset }) {
    const filters = [search ? `%${escapeLike(search)}%` : null, format ?? null];
    const count = await this.pool.query(COUNT_ACTIVE, filters);
    const { rows } = await this.pool.query(LIST_ACTIVE, [...filters, limit, offset]);
    return { items: rows.map(toProduct), total: count.rows[0].total };
  }

  /** Produto ativo pelo id (UUID já validado pelo controller), ou null. */
  async findActiveById(id) {
    const { rows } = await this.pool.query(FIND_ACTIVE_BY_ID, [id]);
    return rows[0] ? toProduct(rows[0]) : null;
  }

  /** Produtos ativos de uma lista de ids, na mesma ordem da lista (carrinho do visitante). */
  async findActiveByIds(ids) {
    if (ids.length === 0) return [];
    const { rows } = await this.pool.query(FIND_ACTIVE_BY_IDS, [ids]);
    const byId = new Map(rows.map((row) => [row.id, toProduct(row)]));
    return ids.filter((id) => byId.has(id)).map((id) => byId.get(id));
  }
}

module.exports = ProductsRepository;
