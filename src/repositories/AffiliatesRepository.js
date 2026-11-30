// SQL de afiliados.

const FIND_BY_CODE = `
  SELECT a.user_id, a.code, a.commission_bps, a.status, u.status AS user_status
  FROM affiliates a
  JOIN users u ON u.id = a.user_id
  WHERE a.code = $1`;

const FIND_BY_USER = `
  SELECT a.user_id, a.code, a.commission_bps, a.status, u.status AS user_status
  FROM affiliates a
  JOIN users u ON u.id = a.user_id
  WHERE a.user_id = $1`;

// Uma comissão por pedido (order_id único): repetir não duplica (PAG-38).
// Fica disponível depois dos 7 dias de arrependimento (ADR-010).
const CREATE_COMMISSION = `
  INSERT INTO affiliate_commissions
    (affiliate_id, order_id, base_cents, commission_bps, amount_cents, available_at)
  VALUES ($1, $2, $3, $4, $5, now() + interval '7 days')
  ON CONFLICT (order_id) DO NOTHING`;

function toAffiliate(row) {
  return {
    userId: row.user_id,
    code: row.code,
    commissionBps: row.commission_bps,
    status: row.status,
    userStatus: row.user_status,
  };
}

class AffiliatesRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async findByCode(db, code) {
    const { rows } = await (db ?? this.pool).query(FIND_BY_CODE, [code]);
    return rows[0] ? toAffiliate(rows[0]) : null;
  }

  async findByUserId(db, userId) {
    const { rows } = await db.query(FIND_BY_USER, [userId]);
    return rows[0] ? toAffiliate(rows[0]) : null;
  }

  async createCommission(db, { affiliateId, orderId, baseCents, commissionBps, amountCents }) {
    await db.query(CREATE_COMMISSION, [
      affiliateId,
      orderId,
      baseCents,
      commissionBps,
      amountCents,
    ]);
  }
}

module.exports = AffiliatesRepository;
