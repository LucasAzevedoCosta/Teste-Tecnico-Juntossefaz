class HealthRepository {
  constructor(pool) {
    this.pool = pool;
  }

  /** Confere se o banco responde. */
  async ping() {
    await this.pool.query('SELECT 1');
    return true;
  }
}

module.exports = HealthRepository;
