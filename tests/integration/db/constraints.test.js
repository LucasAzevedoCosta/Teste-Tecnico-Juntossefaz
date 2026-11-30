// Restrições do banco (CHECK, UNIQUE, índice parcial, chaves estrangeiras) testadas no Postgres real.
const { createTestPool, resetData } = require('../../helpers/db');

const pool = createTestPool();
const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const FK_VIOLATION = '23503';

async function createUser(email = `u${Math.random()}@estante.dev`) {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash) VALUES ('Teste', $1, 'hash') RETURNING id`,
    [email],
  );
  return rows[0].id;
}

async function createCustomer() {
  const id = await createUser();
  await pool.query('INSERT INTO customers (user_id) VALUES ($1)', [id]);
  return id;
}

async function createOrder(userId, extra = {}) {
  const { rows } = await pool.query(
    `INSERT INTO orders (user_id, affiliate_id, amount_cents) VALUES ($1, $2, 3990) RETURNING id`,
    [userId, extra.affiliateId ?? null],
  );
  return rows[0].id;
}

async function createPayment(orderId, reference = `estante-${Math.random()}`) {
  const { rows } = await pool.query(
    `INSERT INTO payments (order_id, gateway, merchant_reference, amount_cents)
     VALUES ($1, 'juntossefaz', $2, 3990) RETURNING id`,
    [orderId, reference],
  );
  return rows[0].id;
}

beforeEach(() => resetData(pool));
afterAll(() => pool.end());

describe('restrições do banco', () => {
  test('produto com price_cents = 0 é recusado', async () => {
    await expect(
      pool.query(
        `INSERT INTO products (title, format, price_cents, file_key) VALUES ('X', 'ebook', 0, 'x.pdf')`,
      ),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  test('status fora da lista é recusado em orders e payments', async () => {
    const userId = await createCustomer();
    await expect(
      pool.query(`INSERT INTO orders (user_id, amount_cents, status) VALUES ($1, 100, 'pago')`, [
        userId,
      ]),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });

    const orderId = await createOrder(userId);
    const paymentId = await createPayment(orderId);
    await expect(
      pool.query(`UPDATE payments SET status = 'aprovado' WHERE id = $1`, [paymentId]),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  test('segundo pagamento pending no mesmo pedido falha com 23505 (PAG-03)', async () => {
    const orderId = await createOrder(await createCustomer());
    await createPayment(orderId);
    await expect(createPayment(orderId)).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  test('depois de expirado, o pedido aceita um novo pagamento pending', async () => {
    const orderId = await createOrder(await createCustomer());
    const first = await createPayment(orderId);
    await pool.query(`UPDATE payments SET status = 'expired' WHERE id = $1`, [first]);
    await expect(createPayment(orderId)).resolves.toBeDefined();
  });

  test('merchant_reference repetido falha (PAG-04)', async () => {
    const userId = await createCustomer();
    await createPayment(await createOrder(userId), 'estante-repetido');
    await expect(
      createPayment(await createOrder(userId), 'estante-repetido'),
    ).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  test('mesmo event_key duas vezes grava uma linha só com ON CONFLICT DO NOTHING (PAG-11)', async () => {
    const paymentId = await createPayment(await createOrder(await createCustomer()));
    const insert = () =>
      pool.query(
        `INSERT INTO payment_events (payment_id, event_key, source, to_status)
         VALUES ($1, 'pagsmile:T1:SUCCESS', 'webhook', 'approved')
         ON CONFLICT (event_key) DO NOTHING`,
        [paymentId],
      );
    await insert();
    const second = await insert();
    expect(second.rowCount).toBe(0);
    const { rows } = await pool.query('SELECT count(*)::int AS total FROM payment_events');
    expect(rows[0].total).toBe(1);
  });

  test('pedido paid sem paid_at é recusado', async () => {
    const orderId = await createOrder(await createCustomer());
    await expect(
      pool.query(`UPDATE orders SET status = 'paid' WHERE id = $1`, [orderId]),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  test('pagamento approved sem approved_at é recusado', async () => {
    const paymentId = await createPayment(await createOrder(await createCustomer()));
    await expect(
      pool.query(`UPDATE payments SET status = 'approved' WHERE id = $1`, [paymentId]),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  test('pedido com affiliate_id igual ao user_id é recusado (PAG-37)', async () => {
    const userId = await createCustomer();
    await pool.query(`INSERT INTO affiliates (user_id, code) VALUES ($1, 'eu-mesmo')`, [userId]);
    await expect(createOrder(userId, { affiliateId: userId })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
    });
  });

  test('código de afiliado com maiúsculas ou espaço é recusado', async () => {
    const userId = await createUser();
    for (const code of ['Parceiro', 'com espaco']) {
      await expect(
        pool.query('INSERT INTO affiliates (user_id, code) VALUES ($1, $2)', [userId, code]),
      ).rejects.toMatchObject({ code: CHECK_VIOLATION });
    }
  });

  test('Lucas@x.com e lucas@x.com não podem coexistir', async () => {
    await createUser('Lucas@x.com');
    await expect(createUser('lucas@x.com')).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  test('papel para quem não é funcionário falha pela chave estrangeira (PAG-45)', async () => {
    const userId = await createUser();
    const { rows } = await pool.query(`INSERT INTO roles (name) VALUES ('admin') RETURNING id`);
    await expect(
      pool.query('INSERT INTO employee_roles (employee_id, role_id) VALUES ($1, $2)', [
        userId,
        rows[0].id,
      ]),
    ).rejects.toMatchObject({ code: FK_VIOLATION });
  });

  test('updated_at muda sozinho depois de um UPDATE', async () => {
    const userId = await createUser();
    await pool.query(`UPDATE users SET updated_at = now() - interval '1 day' WHERE id = $1`, [
      userId,
    ]);
    await pool.query(`UPDATE users SET name = 'Outro nome' WHERE id = $1`, [userId]);
    const { rows } = await pool.query(
      "SELECT updated_at > now() - interval '1 minute' AS recente FROM users WHERE id = $1",
      [userId],
    );
    expect(rows[0].recente).toBe(true);
  });
});
