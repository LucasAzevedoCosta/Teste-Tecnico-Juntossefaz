const fs = require('fs');
const nock = require('nock');
const {
  buildGatewayTestApp,
  blockNetwork,
  JSF_ORIGIN,
  JSF_PATH,
  PAGSMILE_ORIGIN,
} = require('../helpers/gatewayApp');
const { getCsrf } = require('../helpers/csrf');
const { signUp } = require('../helpers/auth');
const { resetAndSeed } = require('../helpers/fixtures');
const { buy } = require('../helpers/purchase');
const { PRODUCTS } = require('../../db/seeds/data');
const jsfCreated = require('../fixtures/juntossefaz/create-payment-201.json');
const jsfErrors = require('../fixtures/juntossefaz/errors-doc.json'); // 503: formato da documentação
const tradePay = require('../fixtures/pagsmile/trade-pay-200.json');

const { app, container } = buildGatewayTestApp();
const pool = container.pool;
let storageDir;
const [pix] = PRODUCTS.filter((p) => p.active);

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

let counter = 0;
function nextJsfPix() {
  counter += 1;
  nock(JSF_ORIGIN)
    .post(`${JSF_PATH}/payments`)
    .reply(201, {
      ...jsfCreated,
      id: `payments_retry_${counter}`,
      pix_code: `PIX_RETRY_${counter}`,
    });
}

const expire = (paymentId) =>
  pool.query(`UPDATE payments SET expires_at = now() - interval '1 minute' WHERE id = $1`, [
    paymentId,
  ]);

async function retry(agent, paymentId, body) {
  const csrf = await getCsrf(agent, `/pagamento/${paymentId}`);
  return agent
    .post(`/pagamento/${paymentId}/novo-pix`)
    .set('Accept', 'application/json')
    .send({ _csrf: csrf, ...body });
}

const paymentsOf = async (paymentId) =>
  (
    await pool.query(
      `SELECT p.id, p.status, p.gateway, p.pix_code IS NOT NULL AS tem_pix, o.status AS pedido
       FROM payments p JOIN orders o ON o.id = p.order_id
       WHERE p.order_id = (SELECT order_id FROM payments WHERE id = $1)
       ORDER BY p.created_at`,
      [paymentId],
    )
  ).rows;

describe('Pix vencido e novo Pix (REQ-15)', () => {
  test('Pix vencido mostra "Gerar novo Pix" e cria outro pagamento para o mesmo pedido (PAG-24)', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    await expire(paymentId);
    const page = await agent.get(`/pagamento/${paymentId}`);
    expect(page.text).toContain('Pix expirado');
    expect(page.text).toContain('Gerar novo Pix');

    nextJsfPix();
    const res = await retry(agent, paymentId, { gateway: 'juntossefaz' });
    expect(res.status).toBe(201);
    expect(res.body.paymentId).not.toBe(paymentId);

    const rows = await paymentsOf(paymentId);
    expect(rows.map((r) => [r.status, r.tem_pix, r.pedido])).toEqual([
      ['expired', true, 'pending'],
      ['pending', true, 'pending'],
    ]);
  });

  test('o novo Pix pode ser em outro gateway (Pagsmile, com CPF)', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    await expire(paymentId);
    await agent.get(`/api/payments/${paymentId}`); // o polling marca como expired
    nock(PAGSMILE_ORIGIN)
      .post('/trade/pay')
      .reply(200, { ...tradePay, trade_no: `TRADE_${Date.now()}` });
    const res = await retry(agent, paymentId, { gateway: 'pagsmile', cpf: '110.323.418-82' });
    expect(res.status).toBe(201);
    const rows = await paymentsOf(paymentId);
    expect(rows[1]).toMatchObject({ gateway: 'pagsmile', status: 'pending', tem_pix: true });
  });

  test('Pagsmile sem CPF: 422', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    await expire(paymentId);
    const res = await retry(agent, paymentId, { gateway: 'pagsmile' });
    expect(res.status).toBe(422);
    expect(res.body.error.fields.cpf).toBeDefined();
  });

  test('pagamento que ficou sem Pix (gateway fora) é cancelado e um novo é criado', async () => {
    nock(JSF_ORIGIN).post(`${JSF_PATH}/payments`).reply(503, jsfErrors.sandbox_unavailable);
    const { agent } = await signUp(app);
    const first = await buy(app, pool, [pix], { agent }).catch(() => null);
    // o buy registra seu próprio nock; o 503 acima é consumido primeiro
    const paymentId = first.paymentId;
    expect((await paymentsOf(paymentId))[0]).toMatchObject({ status: 'pending', tem_pix: false });

    nextJsfPix();
    const res = await retry(agent, paymentId, { gateway: 'juntossefaz' });
    expect(res.status).toBe(201);
    expect((await paymentsOf(paymentId)).map((r) => r.status)).toEqual(['cancelled', 'pending']);
  });

  test('Pix válido pode ser trocado por OUTRO gateway: o atual é cancelado (M4)', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    nock(PAGSMILE_ORIGIN)
      .post('/trade/pay')
      .reply(200, { ...tradePay, trade_no: `TRADE_TROCA_${Date.now()}` });
    const res = await retry(agent, paymentId, { gateway: 'pagsmile', cpf: '11032341882' });
    expect(res.status).toBe(201);
    expect((await paymentsOf(paymentId)).map((r) => [r.gateway, r.status])).toEqual([
      ['juntossefaz', 'cancelled'],
      ['pagsmile', 'pending'],
    ]);
  });

  test('Pix ainda válido no MESMO gateway não pode ser trocado: 409', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    const res = await retry(agent, paymentId, { gateway: 'juntossefaz' });
    expect(res.status).toBe(409);
  });

  test('o mesmo Pix vencido duas vezes: o segundo recebe 409, nunca dois pending (PAG-03)', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    await expire(paymentId);
    nextJsfPix();
    expect((await retry(agent, paymentId, { gateway: 'juntossefaz' })).status).toBe(201);
    const second = await retry(agent, paymentId, { gateway: 'juntossefaz' });
    expect(second.status).toBe(409);
    expect((await paymentsOf(paymentId)).filter((r) => r.status === 'pending')).toHaveLength(1);
  });

  test('pedido já pago: 409', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    await expire(paymentId);
    await pool.query(
      `UPDATE orders SET status = 'paid', paid_at = now()
       WHERE id = (SELECT order_id FROM payments WHERE id = $1)`,
      [paymentId],
    );
    expect((await retry(agent, paymentId, { gateway: 'juntossefaz' })).status).toBe(409);
  });

  test('pagamento de outro cliente: 404', async () => {
    const { paymentId } = await buy(app, pool, [pix]);
    await expire(paymentId);
    const { agent: other } = await signUp(app);
    expect((await retry(other, paymentId, { gateway: 'juntossefaz' })).status).toBe(404);
  });
});

describe('trocar de gateway pela página do Pix (Pix ainda válido)', () => {
  const tradeQuery = require('../fixtures/pagsmile/trade-query-200.json');

  test('Pix do Juntos Se Faz válido: a página oferece só a Pagsmile em "Pagar com outra forma"', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    const page = await agent.get(`/pagamento/${paymentId}`);
    const block = /<details class="switch-gateway"[\s\S]*?<\/details>/.exec(page.text)?.[0];
    expect(block).toBeDefined();
    expect(block).toContain('Pagar com outra forma');
    expect(block).toContain(`action="/pagamento/${paymentId}/novo-pix"`);
    expect(block).toContain('value="pagsmile"');
    expect(block).not.toContain('value="juntossefaz"'); // o mesmo gateway seria 409
    expect(page.text).toContain('Copiar código Pix'); // o Pix atual continua na tela
  });

  test('formulário sem JavaScript troca para a Pagsmile: cancela o atual e abre o novo Pix', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    nock(PAGSMILE_ORIGIN)
      .post('/trade/pay')
      .reply(200, { ...tradePay, trade_no: `TRADE_PAGINA_${Date.now()}` });
    const csrf = await getCsrf(agent, `/pagamento/${paymentId}`);
    const res = await agent
      .post(`/pagamento/${paymentId}/novo-pix`)
      .type('form')
      .send({ _csrf: csrf, gateway: 'pagsmile', cpf: '110.323.418-82' });

    expect(res.status).toBe(302);
    const rows = await paymentsOf(paymentId);
    expect(rows.map((r) => [r.gateway, r.status])).toEqual([
      ['juntossefaz', 'cancelled'],
      ['pagsmile', 'pending'],
    ]);
    expect(res.headers.location).toBe(`/pagamento/${rows[1].id}`);
  });

  test('Pix da Pagsmile válido: a página oferece o Juntos Se Faz, sem campo de CPF', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix], { gateway: 'pagsmile' });
    nock(PAGSMILE_ORIGIN).post('/trade/query').reply(200, tradeQuery);
    const page = await agent.get(`/pagamento/${paymentId}`);
    const block = /<details class="switch-gateway"[\s\S]*?<\/details>/.exec(page.text)?.[0];
    expect(block).toContain('value="juntossefaz"');
    expect(block).not.toContain('value="pagsmile"');
    expect(block).not.toContain('name="cpf"');
  });

  test('sem outro gateway disponível, o bloco não aparece', async () => {
    const solo = buildGatewayTestApp({ PAGSMILE_APP_ID: '', PAGSMILE_SECURITY_KEY: '' });
    const { agent, paymentId } = await buy(solo.app, pool, [pix]);
    const page = await agent.get(`/pagamento/${paymentId}`);
    expect(page.text).not.toContain('switch-gateway');
    await solo.container.close();
  });

  test('pagamento aprovado não oferece troca', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    await container.services.payments.applyResult(paymentId, {
      status: 'approved',
      amountCents: pix.priceCents,
      currency: 'BRL',
      source: 'simulation',
      gatewayStatus: 'approved',
      eventKey: `teste:${paymentId}`,
    });
    const page = await agent.get(`/pagamento/${paymentId}`);
    expect(page.text).not.toContain('switch-gateway');
  });
});
