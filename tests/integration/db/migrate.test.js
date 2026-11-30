const { createTestPool } = require('../../helpers/db');
const { migrate } = require('../../../scripts/migrate');

const pool = createTestPool();
afterAll(() => pool.end());

describe('migrate (scripts/migrate.js)', () => {
  test('registra cada migration aplicada em schema_migrations', async () => {
    const { rows } = await pool.query('SELECT name FROM schema_migrations ORDER BY name');
    expect(rows.map((r) => r.name)).toContain('001_initial.sql');
  });

  test('rodar de novo não reaplica nada (idempotente)', async () => {
    const client = await pool.connect();
    try {
      const applied = await migrate(client, { log: () => {} });
      expect(applied).toEqual([]);
    } finally {
      client.release();
    }
  });

  test('cria as 15 tabelas do modelo', async () => {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS total FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name NOT IN ('schema_migrations', 'session')`,
    );
    expect(rows[0].total).toBe(15);
  });
});
