// SQL de usuários. Métodos que participam de transação recebem o "db" (client da transação).

class UsersRepository {
  constructor(pool) {
    this.pool = pool;
  }

  /** Cria a pessoa (users). E-mail repetido dispara o erro 23505 do índice único. */
  async create(db, { name, email, passwordHash }) {
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       RETURNING id, name, email, status`,
      [name, email, passwordHash],
    );
    return rows[0];
  }

  /** Perfil de cliente (customers). Pode coexistir com afiliado e funcionário. */
  async addCustomerProfile(db, userId) {
    await db.query('INSERT INTO customers (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
  }

  /** Garante o perfil de cliente fora de transação (ex.: funcionário que vai comprar). */
  async ensureCustomer(userId) {
    await this.addCustomerProfile(this.pool, userId);
  }

  /** Única consulta que lê o hash da senha: só para conferir o login. */
  async findForLogin(email) {
    const { rows } = await this.pool.query(
      `SELECT id, name, email, status, password_hash FROM users WHERE lower(email) = lower($1)`,
      [email],
    );
    return rows[0] ?? null;
  }

  async touchLastLogin(userId) {
    await this.pool.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
  }
}

module.exports = UsersRepository;
