// SQL de pedidos. Toda consulta de dados do cliente filtra pelo dono (user_id, PAG-19).

const PAID_PRODUCT_IDS = `
  SELECT DISTINCT oi.product_id
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.id
  WHERE o.user_id = $1 AND o.status = 'paid' AND oi.product_id = ANY($2::uuid[])`;

class OrdersRepository {
  constructor(pool) {
    this.pool = pool;
  }

  /** Quais destes produtos o cliente já comprou (pedido pago). */
  async paidProductIds(userId, productIds, db = this.pool) {
    if (productIds.length === 0) return [];
    const { rows } = await db.query(PAID_PRODUCT_IDS, [userId, productIds]);
    return rows.map((row) => row.product_id);
  }
}

module.exports = OrdersRepository;
