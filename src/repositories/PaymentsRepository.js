// SQL de pagamentos (tentativas de pagamento de um pedido).

const CREATE = `
  INSERT INTO payments (order_id, gateway, merchant_reference, amount_cents)
  VALUES ($1, $2, $3, $4)
  RETURNING id, order_id, gateway, merchant_reference, amount_cents, status`;

// Só grava o Pix se o pagamento ainda estiver pending (não sobrescreve um desfecho).
const ATTACH_PIX = `
  UPDATE payments
  SET gateway_payment_id = $2, pix_code = $3, pix_qr_url = $4, expires_at = $5, gateway_response = $6
  WHERE id = $1 AND status = 'pending'`;

// Pagamento com o pedido e os itens, SEMPRE filtrado pelo dono (PAG-19): outro cliente recebe nada.
const FIND_FOR_OWNER = `
  SELECT p.id, p.order_id, p.gateway, p.merchant_reference, p.gateway_payment_id, p.status,
         p.amount_cents, p.currency, p.pix_code, p.pix_qr_url, p.expires_at, p.approved_at,
         p.created_at, o.status AS order_status,
         (SELECT json_agg(json_build_object('title', oi.title, 'unitPriceCents', oi.unit_price_cents)
                          ORDER BY oi.title)
          FROM order_items oi WHERE oi.order_id = o.id) AS items
  FROM payments p
  JOIN orders o ON o.id = p.order_id
  WHERE p.id = $1 AND o.user_id = $2`;

// Trava o pagamento e o pedido até o fim da transação: duas aprovações ao mesmo tempo
// (webhook + polling, clique duplo) viram uma fila, e a segunda já encontra o status novo (PAG-06).
const LOCK_BY_ID = `
  SELECT p.id, p.order_id, p.gateway, p.status, p.amount_cents, p.currency, p.pix_code,
         p.expires_at, o.status AS order_status, o.amount_cents AS order_amount_cents, o.currency AS order_currency,
         o.affiliate_id, o.user_id
  FROM payments p
  JOIN orders o ON o.id = p.order_id
  WHERE p.id = $1
  FOR UPDATE OF p, o`;

const SET_STATUS = `
  UPDATE payments
  SET status = $2::text,
      approved_at = CASE WHEN $2::text = 'approved' THEN now() ELSE approved_at END
  WHERE id = $1 AND status = $3`;

// event_key único: o mesmo evento (ex.: webhook repetido) só entra uma vez (PAG-11).
const INSERT_EVENT = `
  INSERT INTO payment_events
    (payment_id, event_key, source, gateway_status, from_status, to_status, amount_cents)
  VALUES ($1, $2, $3, $4, $5, $6, $7)
  ON CONFLICT (event_key) DO NOTHING`;

function toPayment(row) {
  return {
    id: row.id,
    orderId: row.order_id,
    gateway: row.gateway,
    merchantReference: row.merchant_reference,
    gatewayPaymentId: row.gateway_payment_id,
    status: row.status,
    amountCents: row.amount_cents,
    currency: row.currency,
    pixCode: row.pix_code,
    qrUrl: row.pix_qr_url,
    expiresAt: row.expires_at,
    approvedAt: row.approved_at,
    createdAt: row.created_at,
    orderStatus: row.order_status,
    items: row.items ?? [],
  };
}

class PaymentsRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async create(db, { orderId, gateway, merchantReference, amountCents }) {
    const { rows } = await db.query(CREATE, [orderId, gateway, merchantReference, amountCents]);
    return {
      id: rows[0].id,
      orderId: rows[0].order_id,
      gateway: rows[0].gateway,
      merchantReference: rows[0].merchant_reference,
      amountCents: rows[0].amount_cents,
      status: rows[0].status,
    };
  }

  async attachPix(paymentId, { gatewayPaymentId, pixCode, qrUrl, expiresAt, gatewayResponse }) {
    await this.pool.query(ATTACH_PIX, [
      paymentId,
      gatewayPaymentId,
      pixCode,
      qrUrl,
      expiresAt,
      gatewayResponse,
    ]);
  }

  /** Pagamento pelo nosso identificador (out_trade_no), usado pelo webhook. */
  async findByReference(gateway, merchantReference) {
    const { rows } = await this.pool.query(
      `SELECT id, gateway_payment_id FROM payments WHERE gateway = $1 AND merchant_reference = $2`,
      [gateway, merchantReference],
    );
    return rows[0] ? { id: rows[0].id, gatewayPaymentId: rows[0].gateway_payment_id } : null;
  }

  async findForOwner(paymentId, userId) {
    const { rows } = await this.pool.query(FIND_FOR_OWNER, [paymentId, userId]);
    return rows[0] ? toPayment(rows[0]) : null;
  }

  async lockById(db, paymentId) {
    const { rows } = await db.query(LOCK_BY_ID, [paymentId]);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      orderId: row.order_id,
      gateway: row.gateway,
      status: row.status,
      amountCents: row.amount_cents,
      currency: row.currency,
      pixCode: row.pix_code,
      expiresAt: row.expires_at,
      orderStatus: row.order_status,
      orderAmountCents: row.order_amount_cents,
      orderCurrency: row.order_currency,
      affiliateId: row.affiliate_id,
      userId: row.user_id,
    };
  }

  /** Muda o status só se ainda estiver no status esperado; devolve true se mudou. */
  async setStatus(db, paymentId, from, to) {
    const { rowCount } = await db.query(SET_STATUS, [paymentId, to, from]);
    return rowCount === 1;
  }

  /** Grava o evento; devolve false se o mesmo event_key já existia (evento repetido). */
  async insertEvent(
    db,
    { paymentId, eventKey, source, gatewayStatus, fromStatus, toStatus, amountCents },
  ) {
    const { rowCount } = await db.query(INSERT_EVENT, [
      paymentId,
      eventKey,
      source,
      gatewayStatus ?? null,
      fromStatus,
      toStatus,
      amountCents ?? null,
    ]);
    return rowCount === 1;
  }
}

module.exports = PaymentsRepository;
module.exports.toPayment = toPayment;
