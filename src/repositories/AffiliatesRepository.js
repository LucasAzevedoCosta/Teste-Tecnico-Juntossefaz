// SQL de afiliados.

const FIND_BY_CODE = `
  SELECT a.user_id, a.code, a.commission_bps, a.status, u.status AS user_status
  FROM affiliates a
  JOIN users u ON u.id = a.user_id
  WHERE a.code = $1`;

class AffiliatesRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async findByCode(db, code) {
    const { rows } = await (db ?? this.pool).query(FIND_BY_CODE, [code]);
    if (!rows[0]) return null;
    return {
      userId: rows[0].user_id,
      code: rows[0].code,
      commissionBps: rows[0].commission_bps,
      status: rows[0].status,
      userStatus: rows[0].user_status,
    };
  }
}

module.exports = AffiliatesRepository;
