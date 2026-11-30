const fs = require('fs');
const nock = require('nock');
const request = require('supertest');
const bcrypt = require('bcrypt');
const { buildGatewayTestApp, blockNetwork } = require('../helpers/gatewayApp');
const { getCsrf } = require('../helpers/csrf');
const { signUp, logIn, uniqueEmail } = require('../helpers/auth');
const { resetAndSeed, userIdByEmail } = require('../helpers/fixtures');
const { buy } = require('../helpers/purchase');
const { PRODUCTS } = require('../../db/seeds/data');
const { TEST_PASSWORD } = require('../../scripts/seed');

const { app, container } = buildGatewayTestApp();
const pool = container.pool;
let storageDir;
const [pix, financas] = PRODUCTS.filter((p) => p.active);

beforeAll(async () => {
  blockNetwork();
  storageDir = await resetAndSeed(pool);
});
afterEach(() => nock.cleanAll());
afterAll(async () => {
  nock.enableNetConnect();
  fs.rmSync(storageDir, { recursive: true, force: true });
  await container.close();
});

/** Funcionário novo com o papel pedido (o seed só tem admin e suporte). */
async function employeeWithRole(role) {
  const email = uniqueEmail(role);
  const hash = await bcrypt.hash(TEST_PASSWORD, 10);
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id`,
    [`Funcionário ${role}`, email, hash],
  );
  await pool.query(`INSERT INTO employees (user_id, job_title) VALUES ($1, $2)`, [
    rows[0].id,
    role,
  ]);
  await pool.query(
    `INSERT INTO employee_roles (employee_id, role_id) SELECT $1, id FROM roles WHERE name = $2`,
    [rows[0].id, role],
  );
  const { agent } = await logIn(app, email, TEST_PASSWORD);
  return { agent, userId: rows[0].id };
}

/** Pedido pago com afiliado (para conferir o cancelamento da comissão). */
async function paidOrderWithAffiliate() {
  const { agent } = await signUp(app);
  await agent.get('/?ref=parceiro-teste');
  const { paymentId } = await buy(app, pool, [financas], { agent });
  await container.services.payments.applyResult(paymentId, {
    status: 'approved',
    amountCents: financas.priceCents,
    currency: 'BRL',
    source: 'simulation',
    gatewayStatus: 'approved',
    eventKey: `teste:${paymentId}`,
  });
  const { rows } = await pool.query('SELECT order_id FROM payments WHERE id = $1', [paymentId]);
  return { orderId: rows[0].order_id, paymentId };
}

async function refund(agent, orderId) {
  const csrf = await getCsrf(agent, '/');
  return agent
    .post(`/admin/pedidos/${orderId}/reembolso`)
    .set('Accept', 'application/json')
    .send({ _csrf: csrf });
}

const orderState = async (orderId) =>
  (
    await pool.query(
      `SELECT o.status AS pedido,
              (SELECT status FROM payments WHERE order_id = o.id ORDER BY created_at DESC LIMIT 1) AS pagamento,
              (SELECT status FROM affiliate_commissions WHERE order_id = o.id) AS comissao
       FROM orders o WHERE o.id = $1`,
      [orderId],
    )
  ).rows[0];

describe('área interna (REQ-22)', () => {
  test('sem login vai para /entrar', async () => {
    const res = await request(app).get('/admin/pedidos');
    expect(res.status).toBe(302);
  });

  test('cliente comum recebe 403 (PAG-45)', async () => {
    const { agent } = await signUp(app);
    const res = await agent.get('/admin/pedidos').set('Accept', 'text/html');
    expect(res.status).toBe(403);
  });

  test('suporte vê os pedidos (orders:read), sem botão de reembolso', async () => {
    const { orderId } = await paidOrderWithAffiliate();
    const { agent } = await logIn(app, 'suporte@estante.dev', TEST_PASSWORD);
    const res = await agent.get('/admin/pedidos');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toContain(financas.title);
    expect(res.text).not.toContain(`/admin/pedidos/${orderId}/reembolso`);
  });

  test('suporte não reembolsa: 403 (PAG-46)', async () => {
    const { orderId } = await paidOrderWithAffiliate();
    const { agent } = await logIn(app, 'suporte@estante.dev', TEST_PASSWORD);
    expect((await refund(agent, orderId)).status).toBe(403);
    expect((await orderState(orderId)).pedido).toBe('paid');
  });

  test('financeiro reembolsa: pedido e pagamento refunded, comissão cancelada (PAG-39)', async () => {
    const { orderId } = await paidOrderWithAffiliate();
    expect((await orderState(orderId)).comissao).toBe('pending');
    const { agent } = await employeeWithRole('financeiro');

    const page = await agent.get('/admin/pedidos');
    expect(page.text).toContain(`/admin/pedidos/${orderId}/reembolso`);

    const res = await refund(agent, orderId);
    expect(res.status).toBe(200);
    expect(await orderState(orderId)).toEqual({
      pedido: 'refunded',
      pagamento: 'refunded',
      comissao: 'cancelled',
    });
    const { rows } = await pool.query(
      `SELECT e.source, e.from_status, e.to_status FROM payment_events e
       JOIN payments p ON p.id = e.payment_id WHERE p.order_id = $1 ORDER BY e.id`,
      [orderId],
    );
    expect(rows.at(-1)).toEqual({ source: 'api', from_status: 'approved', to_status: 'refunded' });
  });

  test('reembolsar de novo ou um pedido não pago: 409', async () => {
    const { orderId } = await paidOrderWithAffiliate();
    const { agent } = await logIn(app, 'admin@estante.dev', TEST_PASSWORD);
    expect((await refund(agent, orderId)).status).toBe(200);
    expect((await refund(agent, orderId)).status).toBe(409);

    const pending = await buy(app, pool, [pix]);
    const { rows } = await pool.query('SELECT order_id FROM payments WHERE id = $1', [
      pending.paymentId,
    ]);
    expect((await refund(agent, rows[0].order_id)).status).toBe(409);
  });

  test('funcionário marcado inactive perde o acesso na mesma sessão (PAG-46)', async () => {
    const { agent, userId } = await employeeWithRole('financeiro');
    expect((await agent.get('/admin/pedidos')).status).toBe(200);
    await pool.query(`UPDATE employees SET status = 'inactive' WHERE user_id = $1`, [userId]);
    expect((await agent.get('/admin/pedidos').set('Accept', 'text/html')).status).toBe(403);
  });

  test('usuário bloqueado perde o acesso na mesma sessão (PAG-46)', async () => {
    const { agent, userId } = await employeeWithRole('financeiro');
    await pool.query(`UPDATE users SET status = 'blocked' WHERE id = $1`, [userId]);
    expect((await agent.get('/admin/pedidos').set('Accept', 'text/html')).status).toBe(403);
  });

  test('papel removido vale na hora: permissões lidas do banco a cada requisição', async () => {
    const { agent, userId } = await employeeWithRole('financeiro');
    await pool.query('DELETE FROM employee_roles WHERE employee_id = $1', [userId]);
    expect((await agent.get('/admin/pedidos').set('Accept', 'text/html')).status).toBe(403);
  });

  test('reembolso sem token CSRF: 403', async () => {
    const { orderId } = await paidOrderWithAffiliate();
    const { agent } = await logIn(app, 'admin@estante.dev', TEST_PASSWORD);
    const res = await agent
      .post(`/admin/pedidos/${orderId}/reembolso`)
      .set('Accept', 'application/json');
    expect(res.status).toBe(403);
    expect((await orderState(orderId)).pedido).toBe('paid');
  });

  test('id inválido: 404', async () => {
    const { agent } = await logIn(app, 'admin@estante.dev', TEST_PASSWORD);
    expect((await refund(agent, 'abc')).status).toBe(404);
  });

  test('a seed dá papéis só a funcionários (PAG-45, chave estrangeira)', async () => {
    const clientId = await userIdByEmail(pool, 'cliente@estante.dev');
    await expect(
      pool.query(
        `INSERT INTO employee_roles (employee_id, role_id) SELECT $1, id FROM roles WHERE name = 'admin'`,
        [clientId],
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });
});
