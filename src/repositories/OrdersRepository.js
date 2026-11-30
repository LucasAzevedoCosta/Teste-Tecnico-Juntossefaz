// SQL de pedidos. Toda consulta de dados do cliente filtra pelo dono (user_id, PAG-19).

const PAID_PRODUCT_IDS = `
  SELECT DISTINCT oi.product_id
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.id
  WHERE o.user_id = $1 AND o.status = 'paid' AND oi.product_id = ANY($2::uuid[])`;

// Pagamento pending criado há pouco: devolvido no clique duplo em vez de criar outro pedido.
const RECENT_PENDING_PAYMENT = `
  SELECT p.id
  FROM payments p
  JOIN orders o ON o.id = p.order_id
  WHERE o.user_id = $1 AND o.status = 'pending' AND p.status = 'pending'
    AND p.created_at > now() - interval '2 minutes'
  ORDER BY p.created_at DESC
  LIMIT 1`;

class OrdersRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async create(db, { userId, affiliateId, amountCents }) {
    const { rows } = await db.query(
      'INSERT INTO orders (user_id, affiliate_id, amount_cents) VALUES ($1, $2, $3) RETURNING id',
      [userId, affiliateId, amountCents],
    );
    return rows[0].id;
  }

  /** Preço e título congelados no item: mudar o produto depois não muda o pedido. */
  async addItem(db, orderId, { productId, unitPriceCents, title }) {
    await db.query(
      `INSERT INTO order_items (order_id, product_id, unit_price_cents, title)
       VALUES ($1, $2, $3, $4)`,
      [orderId, productId, unitPriceCents, title],
    );
  }

  async findRecentPendingPayment(db, userId) {
    const { rows } = await db.query(RECENT_PENDING_PAYMENT, [userId]);
    return rows[0]?.id ?? null;
  }

  /** pending -> paid (com paid_at). Devolve false se o pedido não estava pending. */
  async markPaid(db, orderId) {
    const { rowCount } = await db.query(
      `UPDATE orders SET status = 'paid', paid_at = now() WHERE id = $1 AND status = 'pending'`,
      [orderId],
    );
    return rowCount === 1;
  }

  /** Quais destes produtos o cliente já comprou (pedido pago). */
  async paidProductIds(userId, productIds, db = this.pool) {
    if (productIds.length === 0) return [];
    const { rows } = await db.query(PAID_PRODUCT_IDS, [userId, productIds]);
    return rows.map((row) => row.product_id);
  }
}

module.exports = OrdersRepository;
