const { createTestPool, resetData } = require('../../helpers/db');
const { withTransaction } = require('../../../src/repositories/db');

const pool = createTestPool();
beforeEach(() => resetData(pool));
afterAll(() => pool.end());

const countUsers = async () =>
  (await pool.query('SELECT count(*)::int AS total FROM users')).rows[0].total;

const insertUser = (client, email) =>
  client.query(`INSERT INTO users (name, email, password_hash) VALUES ('T', $1, 'h')`, [email]);

describe('withTransaction', () => {
  test('confirma (COMMIT) tudo quando a função termina bem', async () => {
    const result = await withTransaction(pool, async (client) => {
      await insertUser(client, 'a@estante.dev');
      await insertUser(client, 'b@estante.dev');
      return 'ok';
    });
    expect(result).toBe('ok');
    expect(await countUsers()).toBe(2);
  });

  test('desfaz (ROLLBACK) tudo quando a função lança erro', async () => {
    await expect(
      withTransaction(pool, async (client) => {
        await insertUser(client, 'a@estante.dev');
        throw new Error('falhou no meio');
      }),
    ).rejects.toThrow('falhou no meio');
    expect(await countUsers()).toBe(0);
  });

  test('devolve a conexão ao pool mesmo com erro (release no finally, ARQ-04)', async () => {
    for (let i = 0; i < 8; i += 1) {
      await withTransaction(pool, async () => {
        throw new Error('erro');
      }).catch(() => {});
    }
    // Se alguma conexão vazasse, o pool (máximo 5) travaria aqui.
    expect(pool.waitingCount).toBe(0);
    expect(pool.idleCount).toBe(pool.totalCount);
    await expect(countUsers()).resolves.toBe(0);
  });
});
