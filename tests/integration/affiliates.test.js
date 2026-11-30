const fs = require('fs');
const nock = require('nock');
const request = require('supertest');
const { buildGatewayTestApp, blockNetwork } = require('../helpers/gatewayApp');
const { getCsrf } = require('../helpers/csrf');
const { signUp, logIn } = require('../helpers/auth');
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

const refCookie = (res) =>
  (res.headers['set-cookie'] || []).find((c) => c.startsWith('estante.ref='));

async function approve(paymentId) {
  const { rows } = await pool.query('SELECT amount_cents FROM payments WHERE id = $1', [paymentId]);
  await container.services.payments.applyResult(paymentId, {
    status: 'approved',
    amountCents: rows[0].amount_cents,
    currency: 'BRL',
    source: 'simulation',
    gatewayStatus: 'approved',
    eventKey: `teste:${paymentId}`,
  });
}

const orderOf = async (paymentId) =>
  (
    await pool.query(
      `SELECT o.id, o.affiliate_id FROM orders o JOIN payments p ON p.order_id = o.id
       WHERE p.id = $1`,
      [paymentId],
    )
  ).rows[0];

describe('link de afiliado (REQ-21)', () => {
  test('?ref=codigo grava cookie httpOnly de 30 dias', async () => {
    const res = await request(app).get('/?ref=parceiro-teste');
    const cookie = refCookie(res);
    expect(cookie).toMatch(/^estante\.ref=parceiro-teste;/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Max-Age=2592000/);
  });

  test('código com formato inválido é ignorado', async () => {
    const res = await request(app).get('/?ref=<script>');
    expect(refCookie(res)).toBeUndefined();
  });

  test('compra com o link: o pedido leva o afiliado e a comissão nasce ao pagar', async () => {
    const { agent } = await signUp(app);
    await agent.get('/produto/' + pix.id + '?ref=parceiro-teste');
    const { paymentId } = await buy(app, pool, [pix], { agent });
    const affiliateId = await userIdByEmail(pool, 'afiliado@estante.dev');
    const order = await orderOf(paymentId);
    expect(order.affiliate_id).toBe(affiliateId);

    await approve(paymentId);
    const { rows } = await pool.query(
      'SELECT amount_cents, status FROM affiliate_commissions WHERE order_id = $1',
      [order.id],
    );
    expect(rows).toEqual([{ amount_cents: 79, status: 'pending' }]); // 10% de 790
  });

  test('o afiliado comprando com o próprio link não vira afiliado do pedido (PAG-37)', async () => {
    const { agent } = await logIn(app, 'afiliado@estante.dev', TEST_PASSWORD);
    await agent.get('/?ref=parceiro-teste');
    const { paymentId } = await buy(app, pool, [financas], { agent });
    expect((await orderOf(paymentId)).affiliate_id).toBeNull();
  });
});

describe('ativar perfil e painel do afiliado', () => {
  test('qualquer cliente ativa o perfil com a mesma conta e recebe um código', async () => {
    const { agent, email } = await signUp(app, { name: 'Bruna Lima' });
    const csrf = await getCsrf(agent, '/afiliados/painel');
    const res = await agent.post('/afiliados/ativar').type('form').send({ _csrf: csrf });
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/afiliados/painel');

    const userId = await userIdByEmail(pool, email);
    const { rows } = await pool.query(
      'SELECT code, commission_bps, status FROM affiliates WHERE user_id = $1',
      [userId],
    );
    expect(rows[0].code).toMatch(/^bruna-lima-[0-9a-z]{4}$/);
    expect(rows[0]).toMatchObject({ commission_bps: 1000, status: 'active' });

    const again = await agent
      .post('/afiliados/ativar')
      .type('form')
      .send({ _csrf: await getCsrf(agent, '/afiliados/painel') });
    expect(again.status).toBe(302);
    const count = await pool.query('SELECT count(*)::int AS n FROM affiliates WHERE user_id = $1', [
      userId,
    ]);
    expect(count.rows[0].n).toBe(1);

    const panel = await agent.get('/afiliados/painel');
    expect(panel.text).toContain(`/?ref=${rows[0].code}`);
    expect(panel.headers['cache-control']).toBe('no-store');
  });

  test('quem não é afiliado vê o convite para ativar', async () => {
    const { agent } = await signUp(app);
    const panel = await agent.get('/afiliados/painel');
    expect(panel.text).toContain('Quero ser afiliado');
  });

  test('painel mostra vendas e totais por status; comissão vira disponível após 7 dias (PAG-39)', async () => {
    const affiliateId = await userIdByEmail(pool, 'afiliado@estante.dev');
    const { agent: buyer } = await signUp(app);
    await buyer.get('/?ref=parceiro-teste');
    const first = await buy(app, pool, [financas], { agent: buyer });
    await approve(first.paymentId);

    // Uma venda recente deste próprio teste (não depende da ordem dos testes, ARQ-13).
    const { agent: buyer2 } = await signUp(app);
    await buyer2.get('/?ref=parceiro-teste');
    const recent = await buy(app, pool, [pix], { agent: buyer2 });
    await approve(recent.paymentId);

    // Uma comissão antiga (pagamento há mais de 7 dias) já deve aparecer como disponível.
    await pool.query(
      `UPDATE affiliate_commissions SET available_at = now() - interval '1 day'
       WHERE order_id = $1`,
      [(await orderOf(first.paymentId)).id],
    );

    const { agent } = await logIn(app, 'afiliado@estante.dev', TEST_PASSWORD);
    const panel = await agent.get('/afiliados/painel');
    expect(panel.status).toBe(200);
    expect(panel.text).toContain('parceiro-teste');
    expect(panel.text).toContain('Disponível');
    expect(panel.text).toContain('R$ 1,29'); // 10% de R$ 12,90

    const { rows } = await pool.query(
      `SELECT status FROM affiliate_commissions WHERE order_id = $1`,
      [(await orderOf(first.paymentId)).id],
    );
    expect(rows[0].status).toBe('available');
    // a comissão da venda recente continua pendente (ainda não passou dos 7 dias)
    const pendente = await pool.query(
      `SELECT status FROM affiliate_commissions WHERE order_id = $1 AND affiliate_id = $2`,
      [(await orderOf(recent.paymentId)).id, affiliateId],
    );
    expect(pendente.rows[0].status).toBe('pending');
  });

  test('painel exige login', async () => {
    const res = await request(app).get('/afiliados/painel');
    expect(res.status).toBe(302);
  });
});
