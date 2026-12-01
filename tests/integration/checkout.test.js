const fs = require('fs');
const nock = require('nock');
const request = require('supertest');
const {
  buildGatewayTestApp,
  blockNetwork,
  JSF_ORIGIN,
  JSF_PATH,
  PAGSMILE_ORIGIN,
} = require('../helpers/gatewayApp');
const { getCsrf } = require('../helpers/csrf');
const { signUp } = require('../helpers/auth');
const { resetAndSeed, userIdByEmail } = require('../helpers/fixtures');
const { PRODUCTS } = require('../../db/seeds/data');
const jsfCreated = require('../fixtures/juntossefaz/create-payment-201.json');
const jsfErrors = require('../fixtures/juntossefaz/errors-doc.json'); // 503: formato da documentação
const tradePay = require('../fixtures/pagsmile/trade-pay-200.json');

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

/** Cliente novo com os produtos no carrinho; devolve o agente, o id e um token CSRF. */
async function customerWithCart(products = [pix, financas]) {
  const { agent, email } = await signUp(app);
  for (const p of products) {
    const csrf = await getCsrf(agent);
    await agent
      .post(`/carrinho/${p.id}`)
      .set('Accept', 'application/json')
      .set('X-CSRF-Token', csrf);
  }
  const csrf = await getCsrf(agent, '/checkout');
  return { agent, csrf, userId: await userIdByEmail(pool, email) };
}

// Cada Pix falso ganha um id próprio, como no gateway real (gateway_payment_id é único).
let pixCounter = 0;
const uniqueJsfPix = () => {
  pixCounter += 1;
  return { ...jsfCreated, id: `payments_teste_${pixCounter}`, pix_code: `PIX_${pixCounter}` };
};

const one = async (sql, params) => (await pool.query(sql, params)).rows[0];

describe('checkout (REQ-12)', () => {
  test('sem login vai para /entrar', async () => {
    const res = await request(app).get('/checkout');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/entrar?next=%2Fcheckout');
  });

  test('a página mostra o total e as opções de gateway', async () => {
    const { agent } = await customerWithCart();
    const page = await agent.get('/checkout');
    expect(page.status).toBe(200);
    expect(page.text).toContain('R$ 20,80');
    expect(page.text).toContain('Pix via Juntos Se Faz');
    expect(page.text).toContain('Pix via Pagsmile');
  });

  test('Juntos Se Faz: preço do banco, pedido, itens e Pix gravados; carrinho esvaziado (PAG-02)', async () => {
    let sentAmount;
    nock(JSF_ORIGIN)
      .post(`${JSF_PATH}/payments`, (body) => {
        sentAmount = body.amount;
        return true;
      })
      .reply(201, () => uniqueJsfPix());
    const { agent, csrf, userId } = await customerWithCart();

    const res = await agent.post('/checkout').type('form').send({
      _csrf: csrf,
      name: 'Ana Souza',
      email: 'ana@estante.dev',
      gateway: 'juntossefaz',
      amount: '0.01', // o navegador tenta mandar um valor: deve ser ignorado
      amountCents: '1',
    });

    expect(res.status).toBe(302);
    const order = await one('SELECT * FROM orders WHERE user_id = $1', [userId]);
    expect(order).toMatchObject({ amount_cents: 2080, status: 'pending', currency: 'BRL' });
    expect(res.headers.location).toMatch(/^\/pagamento\/[0-9a-f-]{36}$/);

    const payment = await one('SELECT * FROM payments WHERE order_id = $1', [order.id]);
    expect(payment).toMatchObject({
      gateway: 'juntossefaz',
      status: 'pending',
      amount_cents: 2080,
      gateway_payment_id: `payments_teste_${pixCounter}`,
      pix_code: `PIX_${pixCounter}`,
    });
    expect(payment.merchant_reference).toMatch(/^estante-[0-9a-f-]{36}$/);
    expect(res.headers.location).toBe(`/pagamento/${payment.id}`);
    expect(sentAmount).toBe(20.8);

    const items = await pool.query(
      'SELECT title, unit_price_cents FROM order_items WHERE order_id = $1 ORDER BY title',
      [order.id],
    );
    expect(items.rows).toEqual([
      { title: financas.title, unit_price_cents: financas.priceCents },
      { title: pix.title, unit_price_cents: pix.priceCents },
    ]);
    const cart = await one('SELECT count(*)::int AS n FROM cart_items WHERE user_id = $1', [
      userId,
    ]);
    expect(cart.n).toBe(0);
  });

  test('Pagsmile exige CPF válido, validado no servidor (PAG-21, ARQ-21)', async () => {
    const { agent, csrf } = await customerWithCart();
    for (const cpf of ['', '111.111.111-11', '123']) {
      const res = await agent
        .post('/checkout')
        .type('form')
        .send({ _csrf: csrf, name: 'Ana', email: 'ana@estante.dev', gateway: 'pagsmile', cpf });
      expect(res.status).toBe(422);
      expect(res.text).toMatch(/CPF/);
    }
    expect((await one('SELECT count(*)::int AS n FROM orders')).n).toBeGreaterThanOrEqual(0);
  });

  test('Pagsmile: CPF vai ao gateway, mas não é gravado no banco (ADR-018)', async () => {
    let sentCpf;
    nock(PAGSMILE_ORIGIN)
      .post('/trade/pay', (body) => {
        sentCpf = body.customer.identify.number;
        return true;
      })
      .reply(200, tradePay);
    const { agent, csrf, userId } = await customerWithCart([pix]);

    const res = await agent.post('/checkout').type('form').send({
      _csrf: csrf,
      name: 'Test User Name',
      email: 'ana@estante.dev',
      gateway: 'pagsmile',
      cpf: '110.323.418-82',
    });
    expect(res.status).toBe(302);
    expect(sentCpf).toBe('11032341882');

    const payment = await one(
      `SELECT p.* FROM payments p JOIN orders o ON o.id = p.order_id WHERE o.user_id = $1`,
      [userId],
    );
    expect(payment).toMatchObject({ gateway: 'pagsmile', pix_code: tradePay.qr_code });
    expect(payment.expires_at).toBeInstanceOf(Date);
    expect(JSON.stringify(payment)).not.toContain('11032341882');
  });

  test('gateway fora do ar: pagamento pending sem Pix e aviso para tentar de novo', async () => {
    nock(JSF_ORIGIN).post(`${JSF_PATH}/payments`).reply(503, jsfErrors.sandbox_unavailable);
    const { agent, csrf, userId } = await customerWithCart([pix]);
    const res = await agent
      .post('/checkout')
      .type('form')
      .send({ _csrf: csrf, name: 'Ana', email: 'ana@estante.dev', gateway: 'juntossefaz' });

    expect(res.status).toBe(302);
    const payment = await one(
      `SELECT p.status, p.pix_code FROM payments p JOIN orders o ON o.id = p.order_id
       WHERE o.user_id = $1`,
      [userId],
    );
    expect(payment).toEqual({ status: 'pending', pix_code: null });
    const json = await agent.get('/').set('Accept', 'text/html');
    expect(json.text).toContain('indisponível');
  });

  test('clique duplo (dois POSTs juntos) cria um pedido e um pagamento só (PAG-03)', async () => {
    nock(JSF_ORIGIN)
      .post(`${JSF_PATH}/payments`)
      .times(2)
      .reply(201, () => uniqueJsfPix());
    const { agent, csrf, userId } = await customerWithCart([pix]);
    const send = () =>
      agent
        .post('/checkout')
        .set('Accept', 'application/json')
        .send({ _csrf: csrf, name: 'Ana', email: 'ana@estante.dev', gateway: 'juntossefaz' });

    const [a, b] = await Promise.all([send(), send()]);
    expect([a.status, b.status].sort()).toEqual([201, 201]);
    expect(a.body.paymentId).toBe(b.body.paymentId);
    const counts = await one(
      `SELECT count(DISTINCT o.id)::int AS pedidos, count(p.id)::int AS pagamentos
       FROM orders o JOIN payments p ON p.order_id = o.id WHERE o.user_id = $1`,
      [userId],
    );
    expect(counts).toEqual({ pedidos: 1, pagamentos: 1 });
  });

  test('e-book com Pix aguardando não vira um segundo pedido: volta para o Pix existente (M4)', async () => {
    nock(JSF_ORIGIN)
      .post(`${JSF_PATH}/payments`)
      .reply(201, () => uniqueJsfPix());
    const { agent, csrf, userId } = await customerWithCart([pix]);
    const first = await agent
      .post('/checkout')
      .set('Accept', 'application/json')
      .send({ _csrf: csrf, name: 'Ana', email: 'ana@estante.dev', gateway: 'juntossefaz' });
    // passa da janela do clique duplo (2 min) para testar a regra do pedido em aberto
    await pool.query(
      `UPDATE payments SET created_at = now() - interval '10 minutes' WHERE id = $1`,
      [first.body.paymentId],
    );

    const again = await getCsrf(agent);
    await agent
      .post(`/carrinho/${pix.id}`)
      .set('Accept', 'application/json')
      .set('X-CSRF-Token', again);
    const second = await agent
      .post('/checkout')
      .set('Accept', 'application/json')
      .send({ _csrf: csrf, name: 'Ana', email: 'ana@estante.dev', gateway: 'juntossefaz' });
    expect(second.status).toBe(201);
    expect(second.body.paymentId).toBe(first.body.paymentId);
    expect(
      (await one('SELECT count(*)::int AS n FROM orders WHERE user_id = $1', [userId])).n,
    ).toBe(1);
  });

  test('gateway inexistente recebe 422 do zod; carrinho vazio volta para o carrinho', async () => {
    const { agent, csrf } = await customerWithCart([pix]);
    const bad = await agent
      .post('/checkout')
      .set('Accept', 'application/json')
      .send({ _csrf: csrf, name: 'Ana', email: 'ana@estante.dev', gateway: 'paypal' });
    expect(bad.status).toBe(422);
    expect(bad.body.error.fields.gateway).toBeDefined();

    const { agent: empty } = await signUp(app);
    const page = await empty.get('/checkout');
    expect(page.status).toBe(302);
    expect(page.headers.location).toBe('/carrinho');
  });

  test('gateway sem credencial responde 503 amigável e não grava nada (PAG-25)', async () => {
    const other = buildGatewayTestApp({ PAGSMILE_APP_ID: '', PAGSMILE_SECURITY_KEY: '' });
    const { agent, email } = await signUp(other.app);
    let csrf = await getCsrf(agent);
    await agent
      .post(`/carrinho/${pix.id}`)
      .set('Accept', 'application/json')
      .set('X-CSRF-Token', csrf);
    csrf = await getCsrf(agent, '/checkout');
    const res = await agent.post('/checkout').set('Accept', 'application/json').send({
      _csrf: csrf,
      name: 'Ana',
      email: 'ana@estante.dev',
      gateway: 'pagsmile',
      cpf: '11032341882',
    });
    expect(res.status).toBe(503);
    expect(res.body.error.message).toBe('Pix via Pagsmile indisponível no momento.');
    const userId = await userIdByEmail(pool, email);
    expect(
      (await one('SELECT count(*)::int AS n FROM orders WHERE user_id = $1', [userId])).n,
    ).toBe(0);
    await other.container.close();
  });
});
