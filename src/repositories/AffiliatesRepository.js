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

// Comissões que passaram do prazo de 7 dias viram disponíveis (atualizadas ao abrir o painel).
const PROMOTE_AVAILABLE = `
  UPDATE affiliate_commissions SET status = 'available'
  WHERE affiliate_id = $1 AND status = 'pending' AND available_at <= now()`;

const TOTALS_BY_STATUS = `
  SELECT status, count(*)::int AS quantity, COALESCE(sum(amount_cents), 0)::int AS amount_cents
  FROM affiliate_commissions
  WHERE affiliate_id = $1
  GROUP BY status`;

// Sem dados do comprador: o afiliado vê só valores e datas.
const RECENT = `
  SELECT created_at, base_cents, commission_bps, amount_cents, status, available_at
  FROM affiliate_commissions
  WHERE affiliate_id = $1
  ORDER BY created_at DESC
  LIMIT 20`;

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
    const { rows } = await (db ?? this.pool).query(FIND_BY_USER, [userId]);
    return rows[0] ? toAffiliate(rows[0]) : null;
  }

  /** Novo perfil de afiliado. Código repetido dispara 23505 (UNIQUE). */
  async create(userId, code) {
    await this.pool.query('INSERT INTO affiliates (user_id, code) VALUES ($1, $2)', [userId, code]);
  }

  async promoteAvailable(affiliateId) {
    await this.pool.query(PROMOTE_AVAILABLE, [affiliateId]);
  }

  async totalsByStatus(affiliateId) {
    const { rows } = await this.pool.query(TOTALS_BY_STATUS, [affiliateId]);
    return rows.map((row) => ({
      status: row.status,
      quantity: row.quantity,
      amountCents: row.amount_cents,
    }));
  }

  async recentCommissions(affiliateId) {
    const { rows } = await this.pool.query(RECENT, [affiliateId]);
    return rows.map((row) => ({
      createdAt: row.created_at,
      baseCents: row.base_cents,
      commissionBps: row.commission_bps,
      amountCents: row.amount_cents,
      status: row.status,
      availableAt: row.available_at,
    }));
  }

  /** Reembolso: comissão pendente ou disponível vira cancelled; devolve o status anterior. */
  async cancelCommission(db, orderId) {
    const { rows } = await db.query(
      `UPDATE affiliate_commissions SET status = 'cancelled'
       WHERE order_id = $1 AND status IN ('pending', 'available')
       RETURNING id`,
      [orderId],
    );
    if (rows.length) return 'cancelled';
    const paid = await db.query(
      `SELECT 1 FROM affiliate_commissions WHERE order_id = $1 AND status = 'paid'`,
      [orderId],
    );
    return paid.rowCount ? 'already_paid' : 'none';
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
