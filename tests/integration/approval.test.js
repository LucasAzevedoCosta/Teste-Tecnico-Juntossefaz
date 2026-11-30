const fs = require('fs');
const nock = require('nock');
const {
  buildGatewayTestApp,
  blockNetwork,
  JSF_ORIGIN,
  JSF_PATH,
} = require('../helpers/gatewayApp');
const { getCsrf } = require('../helpers/csrf');
const { signUp } = require('../helpers/auth');
const { resetAndSeed, userIdByEmail } = require('../helpers/fixtures');
const { buy } = require('../helpers/purchase');
const { PRODUCTS } = require('../../db/seeds/data');
const approvedFixture = require('../fixtures/juntossefaz/approve-200.json');

const { app, container } = buildGatewayTestApp({ PAYMENT_SIMULATION_ENABLED: 'true' });
const pool = container.pool;
const service = container.services.payments;
let storageDir;
const [pix, financas, receitas] = PRODUCTS.filter((p) => p.active);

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

const one = async (sql, params) => (await pool.query(sql, params)).rows[0];
const state = (paymentId) =>
  one(
    `SELECT p.status, p.approved_at, o.status AS order_status, o.paid_at,
            (SELECT count(*)::int FROM payment_events e WHERE e.payment_id = p.id) AS events,
            (SELECT count(*)::int FROM affiliate_commissions c WHERE c.order_id = o.id) AS commissions
     FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.id = $1`,
    [paymentId],
  );

async function simulate(agent, paymentId, outcome, gatewayPaymentId) {
  if (gatewayPaymentId) {
    nock(JSF_ORIGIN)
      .post(`${JSF_PATH}/payments/${gatewayPaymentId}/${outcome}`)
      .reply(200, {
        ...approvedFixture,
        id: gatewayPaymentId,
        status: outcome === 'approve' ? 'approved' : 'declined',
      });
  }
  const csrf = await getCsrf(agent, `/pagamento/${paymentId}`);
  return agent
    .post(`/pagamento/${paymentId}/simular`)
    .set('Accept', 'application/json')
    .send({ _csrf: csrf, outcome });
}

/** Pedido pendente de um cliente indicado pelo afiliado do seed (afiliado@estante.dev, 10%). */
async function pendingOrderWithAffiliate(amountCents = 999) {
  const { email } = await signUp(app);
  const buyer = await userIdByEmail(pool, email);
  const affiliate = await userIdByEmail(pool, 'afiliado@estante.dev');
  const order = await one(
    `INSERT INTO orders (user_id, affiliate_id, amount_cents) VALUES ($1, $2, $3) RETURNING id`,
    [buyer, affiliate, amountCents],
  );
  await pool.query(
    `INSERT INTO order_items (order_id, product_id, unit_price_cents, title)
     VALUES ($1, $2, $3, 'Item')`,
    [order.id, receitas.id, amountCents],
  );
  const payment = await one(
    `INSERT INTO payments (order_id, gateway, merchant_reference, amount_cents)
     VALUES ($1, 'juntossefaz', $2, $3) RETURNING id`,
    [order.id, `estante-teste-${Date.now()}-${Math.random()}`, amountCents],
  );
  return { paymentId: payment.id, orderId: order.id, affiliate };
}

const approve = (paymentId, amountCents, extra = {}) =>
  service.applyResult(paymentId, {
    status: 'approved',
    amountCents,
    currency: 'BRL',
    source: 'webhook',
    gatewayStatus: 'SUCCESS',
    eventKey: `teste:${paymentId}:SUCCESS`,
    ...extra,
  });

describe('simulação de pagamento (REQ-14, ADR-021)', () => {
  test('a página mostra o aviso de testes e os botões de simulação', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    const page = await agent.get(`/pagamento/${paymentId}`);
    expect(page.text).toContain('Ambiente de testes: nenhum dinheiro real');
    expect(page.text).toContain(`action="/pagamento/${paymentId}/simular"`);
  });

  test('aprovar: pagamento approved, pedido paid e um evento, tudo junto', async () => {
    const { agent, paymentId, gatewayPaymentId } = await buy(app, pool, [pix]);
    const res = await simulate(agent, paymentId, 'approve', gatewayPaymentId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'approved' });

    const after = await state(paymentId);
    expect(after).toMatchObject({ status: 'approved', order_status: 'paid', events: 1 });
    expect(after.approved_at).toBeInstanceOf(Date);
    expect(after.paid_at).toBeInstanceOf(Date);
    const event = await one(
      'SELECT source, from_status, to_status FROM payment_events WHERE payment_id = $1',
      [paymentId],
    );
    expect(event).toEqual({ source: 'simulation', from_status: 'pending', to_status: 'approved' });
  });

  test('formulário sem JavaScript volta para a página do Pix', async () => {
    const { agent, paymentId, gatewayPaymentId } = await buy(app, pool, [pix]);
    nock(JSF_ORIGIN)
      .post(`${JSF_PATH}/payments/${gatewayPaymentId}/approve`)
      .reply(200, { ...approvedFixture, id: gatewayPaymentId });
    const csrf = await getCsrf(agent, `/pagamento/${paymentId}`);
    const res = await agent
      .post(`/pagamento/${paymentId}/simular`)
      .type('form')
      .send({ _csrf: csrf, outcome: 'approve' });
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`/pagamento/${paymentId}`);
    const page = await agent.get(`/pagamento/${paymentId}`);
    expect(page.text).toContain('Pagamento aprovado');
  });

  test('simular de novo depois de aprovado: 409 e nenhum evento a mais (PAG-11)', async () => {
    const { agent, paymentId, gatewayPaymentId } = await buy(app, pool, [pix]);
    await simulate(agent, paymentId, 'approve', gatewayPaymentId);
    const again = await simulate(agent, paymentId, 'approve');
    expect(again.status).toBe(409);
    expect((await state(paymentId)).events).toBe(1);
  });

  test('recusar: pagamento declined e pedido continua pending', async () => {
    const { agent, paymentId, gatewayPaymentId } = await buy(app, pool, [financas]);
    await simulate(agent, paymentId, 'decline', gatewayPaymentId);
    expect(await state(paymentId)).toMatchObject({ status: 'declined', order_status: 'pending' });
  });

  test('pagamento de outro cliente: 404; da Pagsmile: 409; sem CSRF: 403 (PAG-29)', async () => {
    const { paymentId } = await buy(app, pool, [pix]);
    const { agent: other } = await signUp(app);
    expect((await simulate(other, paymentId, 'approve')).status).toBe(404);

    const pagsmile = await buy(app, pool, [financas], { gateway: 'pagsmile' });
    expect((await simulate(pagsmile.agent, pagsmile.paymentId, 'approve')).status).toBe(409);

    const noCsrf = await pagsmile.agent
      .post(`/pagamento/${pagsmile.paymentId}/simular`)
      .set('Accept', 'application/json')
      .send({ outcome: 'approve' });
    expect(noCsrf.status).toBe(403);
  });

  test('resultado diferente de approve/decline recebe 422', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    expect((await simulate(agent, paymentId, 'refund')).status).toBe(422);
  });
});

describe('aprovação segura (applyResult)', () => {
  test('duas aprovações ao mesmo tempo: um evento, um pedido pago, uma comissão (PAG-06)', async () => {
    const { paymentId } = await pendingOrderWithAffiliate();
    const results = await Promise.all([
      approve(paymentId, 999),
      approve(paymentId, 999, { eventKey: `outra:${paymentId}` }),
    ]);
    expect(results.filter((r) => r.changed)).toHaveLength(1);
    expect(await state(paymentId)).toMatchObject({
      status: 'approved',
      order_status: 'paid',
      events: 1,
      commissions: 1,
    });
  });

  test('o mesmo evento repetido não muda nada (PAG-11)', async () => {
    const { paymentId } = await pendingOrderWithAffiliate();
    await approve(paymentId, 999);
    await approve(paymentId, 999);
    await approve(paymentId, 999);
    expect(await state(paymentId)).toMatchObject({ events: 1, commissions: 1 });
  });

  test('valor diferente do pedido não aprova e gera alerta (PAG-35)', async () => {
    const { paymentId } = await pendingOrderWithAffiliate(999);
    const result = await approve(paymentId, 1);
    expect(result).toEqual({ changed: false, reason: 'amount_mismatch' });
    expect(await state(paymentId)).toMatchObject({
      status: 'pending',
      order_status: 'pending',
      events: 0,
      commissions: 0,
    });
  });

  test('moeda diferente também não aprova (PAG-35)', async () => {
    const { paymentId } = await pendingOrderWithAffiliate(999);
    const result = await approve(paymentId, 999, { currency: 'USD' });
    expect(result.reason).toBe('amount_mismatch');
  });

  test('comissão só nasce no pagamento: 10% de 999 = 99, disponível em 7 dias (PAG-38, PAG-40)', async () => {
    const { paymentId, orderId, affiliate } = await pendingOrderWithAffiliate(999);
    expect((await state(paymentId)).commissions).toBe(0); // pedido pendente: sem comissão

    await approve(paymentId, 999);
    const commission = await one(
      `SELECT affiliate_id, base_cents, commission_bps, amount_cents, status,
              round(extract(epoch FROM available_at - now()) / 86400) AS dias
       FROM affiliate_commissions WHERE order_id = $1`,
      [orderId],
    );
    expect(commission).toMatchObject({
      affiliate_id: affiliate,
      base_cents: 999,
      commission_bps: 1000,
      amount_cents: 99,
      status: 'pending',
    });
    expect(Number(commission.dias)).toBe(7);
  });

  test('afiliado suspenso no momento do pagamento não recebe comissão', async () => {
    const { paymentId, affiliate } = await pendingOrderWithAffiliate(999);
    await pool.query(`UPDATE affiliates SET status = 'suspended' WHERE user_id = $1`, [affiliate]);
    await approve(paymentId, 999);
    expect(await state(paymentId)).toMatchObject({ order_status: 'paid', commissions: 0 });
    await pool.query(`UPDATE affiliates SET status = 'active' WHERE user_id = $1`, [affiliate]);
  });
});

describe('simulação desligada (PAG-29)', () => {
  const off = buildGatewayTestApp(); // PAYMENT_SIMULATION_ENABLED padrão: false
  afterAll(() => off.container.close());

  test('a rota não existe (404) e o botão não aparece', async () => {
    const { agent, paymentId } = await buy(off.app, pool, [pix]);
    const page = await agent.get(`/pagamento/${paymentId}`);
    expect(page.text).not.toContain('/simular');
    expect(page.text).not.toContain('Ambiente de testes: nenhum dinheiro real');
    const csrf = await getCsrf(agent, `/pagamento/${paymentId}`);
    const res = await agent
      .post(`/pagamento/${paymentId}/simular`)
      .set('Accept', 'application/json')
      .send({ _csrf: csrf, outcome: 'approve' });
    expect(res.status).toBe(404);
  });
});

describe('conciliação (revisão de segurança, A3)', () => {
  test('aprovação que chega depois do Pix expirado gera alerta para conciliar', async () => {
    const { paymentId } = await pendingOrderWithAffiliate(999);
    await pool.query(`UPDATE payments SET status = 'expired' WHERE id = $1`, [paymentId]);
    const spy = jest.spyOn(service.logger, 'error');
    const result = await approve(paymentId, 999);
    expect(result).toEqual({ changed: false, reason: 'not_pending' });
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ paymentId, currentStatus: 'expired' }),
      expect.stringMatching(/conciliar/),
    );
    spy.mockRestore();
  });

  test('pedido que não está mais aberto desfaz a aprovação inteira (regra 5)', async () => {
    const { paymentId, orderId } = await pendingOrderWithAffiliate(999);
    await pool.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [orderId]);
    await expect(approve(paymentId, 999)).rejects.toMatchObject({ status: 409 });
    expect(await state(paymentId)).toMatchObject({
      status: 'pending',
      events: 0,
      commissions: 0,
    });
  });
});
