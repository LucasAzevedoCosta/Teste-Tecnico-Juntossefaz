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
}

module.exports = PaymentsRepository;
