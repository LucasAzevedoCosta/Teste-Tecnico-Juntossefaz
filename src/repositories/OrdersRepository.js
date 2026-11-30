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

// Pedidos do cliente numa consulta só (ARQ-10): itens agregados em JSON e o último pagamento
// de cada pedido pelo LATERAL. Filtra pelo dono (PAG-19).
const LIST_FOR_OWNER = `
  SELECT o.id, o.amount_cents, o.status, o.created_at, o.paid_at,
         (SELECT json_agg(json_build_object('productId', oi.product_id, 'title', oi.title,
                                            'unitPriceCents', oi.unit_price_cents)
                          ORDER BY oi.title)
          FROM order_items oi WHERE oi.order_id = o.id) AS items,
         lp.id AS payment_id, lp.status AS payment_status, lp.gateway AS payment_gateway
  FROM orders o
  LEFT JOIN LATERAL (
    SELECT p.id, p.status, p.gateway FROM payments p
    WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1
  ) lp ON true
  WHERE o.user_id = $1
  ORDER BY o.created_at DESC`;

// E-books de pedidos PAGOS (um por produto, mesmo comprado de novo).
const PURCHASED_BOOKS = `
  SELECT DISTINCT ON (p.id) p.id, p.title, p.author, p.format, p.cover_url, o.paid_at
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.id
  JOIN products p ON p.id = oi.product_id
  WHERE o.user_id = $1 AND o.status = 'paid'
  ORDER BY p.id, o.paid_at`;

// O cliente tem este e-book em algum pedido? E em algum pedido pago?
const DOWNLOAD_INFO = `
  SELECT p.file_key, bool_or(o.status = 'paid') AS paid
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.id
  JOIN products p ON p.id = oi.product_id
  WHERE o.user_id = $1 AND oi.product_id = $2
  GROUP BY p.file_key`;

// Painel interno: pedidos recentes de todos os clientes, numa consulta só (ARQ-10).
const LIST_RECENT = `
  SELECT o.id, o.amount_cents, o.status, o.created_at, o.paid_at, u.name AS customer_name,
         u.email AS customer_email,
         (SELECT json_agg(oi.title ORDER BY oi.title) FROM order_items oi WHERE oi.order_id = o.id)
           AS titles,
         lp.status AS payment_status, lp.gateway AS payment_gateway
  FROM orders o
  JOIN users u ON u.id = o.user_id
  LEFT JOIN LATERAL (
    SELECT p.status, p.gateway FROM payments p
    WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1
  ) lp ON true
  ORDER BY o.created_at DESC
  LIMIT $1`;

// Produtos que já estão num pedido em aberto com Pix aguardando (para não pagar duas vezes).
const OPEN_PENDING_PAYMENTS = `
  SELECT DISTINCT ON (oi.product_id) oi.product_id, p.id AS payment_id
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.id
  JOIN payments p ON p.order_id = o.id AND p.status = 'pending'
  WHERE o.user_id = $1 AND o.status = 'pending' AND oi.product_id = ANY($2::uuid[])
  ORDER BY oi.product_id, p.created_at DESC`;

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

  async openPendingPayments(db, userId, productIds) {
    if (productIds.length === 0) return [];
    const { rows } = await db.query(OPEN_PENDING_PAYMENTS, [userId, productIds]);
    return rows.map((row) => ({ productId: row.product_id, paymentId: row.payment_id }));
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

  async listForOwner(userId) {
    const { rows } = await this.pool.query(LIST_FOR_OWNER, [userId]);
    return rows.map((row) => ({
      id: row.id,
      amountCents: row.amount_cents,
      status: row.status,
      createdAt: row.created_at,
      paidAt: row.paid_at,
      items: row.items ?? [],
      lastPayment: row.payment_id
        ? { id: row.payment_id, status: row.payment_status, gateway: row.payment_gateway }
        : null,
    }));
  }

  async purchasedBooks(userId) {
    const { rows } = await this.pool.query(PURCHASED_BOOKS, [userId]);
    return rows
      .map((row) => ({
        id: row.id,
        title: row.title,
        author: row.author,
        format: row.format,
        coverUrl: row.cover_url,
        paidAt: row.paid_at,
      }))
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  }

  async downloadInfo(userId, productId) {
    const { rows } = await this.pool.query(DOWNLOAD_INFO, [userId, productId]);
    return rows[0] ? { fileKey: rows[0].file_key, paid: rows[0].paid } : null;
  }

  async listRecent(limit = 50) {
    const { rows } = await this.pool.query(LIST_RECENT, [limit]);
    return rows.map((row) => ({
      id: row.id,
      amountCents: row.amount_cents,
      status: row.status,
      createdAt: row.created_at,
      paidAt: row.paid_at,
      customerName: row.customer_name,
      customerEmail: row.customer_email,
      titles: row.titles ?? [],
      paymentStatus: row.payment_status,
      paymentGateway: row.payment_gateway,
    }));
  }

  /** Trava o pedido para o reembolso. */
  async lockById(db, orderId) {
    const { rows } = await db.query('SELECT id, status FROM orders WHERE id = $1 FOR UPDATE', [
      orderId,
    ]);
    return rows[0] ?? null;
  }

  async setStatus(db, orderId, from, to) {
    const { rowCount } = await db.query(
      'UPDATE orders SET status = $2::text WHERE id = $1 AND status = $3::text',
      [orderId, to, from],
    );
    return rowCount === 1;
  }

  /** Pagamento aprovado do pedido (travado), para virar refunded. */
  async lockApprovedPayment(db, orderId) {
    const { rows } = await db.query(
      `SELECT id FROM payments WHERE order_id = $1 AND status = 'approved' FOR UPDATE`,
      [orderId],
    );
    return rows[0] ?? null;
  }

  /** Quais destes produtos o cliente já comprou (pedido pago). */
  async paidProductIds(userId, productIds, db = this.pool) {
    if (productIds.length === 0) return [];
    const { rows } = await db.query(PAID_PRODUCT_IDS, [userId, productIds]);
    return rows.map((row) => row.product_id);
  }
}

module.exports = OrdersRepository;
