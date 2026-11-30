// SQL do carrinho. O carrinho NÃO guarda preço: o preço vem sempre de products (PAG-41).

const LIST_ITEMS = `
  SELECT p.id, p.title, p.author, p.format, p.price_cents, p.cover_url, p.active
  FROM cart_items ci
  JOIN products p ON p.id = ci.product_id
  WHERE ci.user_id = $1
  ORDER BY ci.added_at, p.title`;

const COUNT_ACTIVE = `
  SELECT count(*)::int AS total
  FROM cart_items ci
  JOIN products p ON p.id = ci.product_id
  WHERE ci.user_id = $1 AND p.active = true`;

// Trava as linhas do carrinho até o fim da transação: um segundo checkout simultâneo
// (clique duplo) espera e depois encontra o carrinho já vazio (PAG-03).
const LOCK_FOR_CHECKOUT = `
  SELECT p.id, p.title, p.price_cents, p.active
  FROM cart_items ci
  JOIN products p ON p.id = ci.product_id
  WHERE ci.user_id = $1
  ORDER BY ci.added_at, p.title
  FOR UPDATE OF ci`;

class CartRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async listItems(userId) {
    const { rows } = await this.pool.query(LIST_ITEMS, [userId]);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      author: row.author,
      format: row.format,
      priceCents: row.price_cents,
      coverUrl: row.cover_url,
      active: row.active,
    }));
  }

  /** A chave primária (user_id, product_id) impede o mesmo e-book duas vezes (PAG-42). */
  async add(userId, productId) {
    await this.pool.query(
      'INSERT INTO cart_items (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [userId, productId],
    );
  }

  async remove(userId, productId) {
    await this.pool.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [
      userId,
      productId,
    ]);
  }

  async lockForCheckout(db, userId) {
    const { rows } = await db.query(LOCK_FOR_CHECKOUT, [userId]);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      priceCents: row.price_cents,
      active: row.active,
    }));
  }

  async clear(db, userId) {
    await db.query('DELETE FROM cart_items WHERE user_id = $1', [userId]);
  }

  async count(userId) {
    const { rows } = await this.pool.query(COUNT_ACTIVE, [userId]);
    return rows[0].total;
  }
}

module.exports = CartRepository;
