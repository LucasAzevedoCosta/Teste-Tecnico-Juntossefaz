const fs = require('fs');
const nock = require('nock');
const request = require('supertest');
const { buildGatewayTestApp, blockNetwork } = require('../helpers/gatewayApp');
const { signUp } = require('../helpers/auth');
const { resetAndSeed } = require('../helpers/fixtures');
const { buy } = require('../helpers/purchase');
const { PRODUCTS } = require('../../db/seeds/data');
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

describe('página do Pix (REQ-13)', () => {
  test('mostra QR gerado do pix_code, código para copiar e "Aguardando pagamento"', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    const res = await agent.get(`/pagamento/${paymentId}`);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toContain('Aguardando pagamento');
    expect(res.text).toMatch(/<img[^>]+src="data:image\/png;base64,[^"]+"/); // QR do Juntos Se Faz
    expect(res.text).toMatch(/<textarea[^>]*readonly[^>]*>PIX_COMPRA_\d+<\/textarea>/); // plano B
    expect(res.text).toContain('Copiar código Pix');
    expect(res.text).toContain('R$ 7,90');
    expect(res.text).toContain('src="/js/pagamento.js"');
    expect(res.text).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
  });

  test('Pagsmile usa a imagem qr_code_url do gateway', async () => {
    const { agent, paymentId } = await buy(app, pool, [financas], { gateway: 'pagsmile' });
    // A página consulta o status na Pagsmile (REQ-20); o sandbox real responde PROCESSING.
    const { PAGSMILE_ORIGIN } = require('../helpers/gatewayApp');
    nock(PAGSMILE_ORIGIN)
      .post('/trade/query')
      .reply(200, require('../fixtures/pagsmile/trade-query-200.json'));
    const res = await agent.get(`/pagamento/${paymentId}`);
    expect(res.text).toContain(`src="${tradePay.qr_code_url}"`);
    expect(res.text).toContain(tradePay.qr_code);
  });

  test('outro cliente recebe 404, não 403: nem confirma que o pagamento existe (PAG-19)', async () => {
    const { paymentId } = await buy(app, pool, [pix]);
    const { agent: other } = await signUp(app);
    const page = await other.get(`/pagamento/${paymentId}`).set('Accept', 'text/html');
    const api = await other.get(`/api/payments/${paymentId}`);
    expect(page.status).toBe(404);
    expect(api.status).toBe(404);
  });

  test('sem login: página vai para /entrar e API responde 401', async () => {
    const { paymentId } = await buy(app, pool, [pix]);
    expect((await request(app).get(`/pagamento/${paymentId}`)).status).toBe(302);
    expect((await request(app).get(`/api/payments/${paymentId}`)).status).toBe(401);
  });

  test('id inválido responde 404', async () => {
    const { agent } = await signUp(app);
    expect((await agent.get('/pagamento/123').set('Accept', 'text/html')).status).toBe(404);
    expect((await agent.get('/api/payments/123')).status).toBe(404);
  });
});

describe('GET /api/payments/:id (polling, ARQ-15)', () => {
  test('lê o status do banco, com no-store', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    const res = await agent.get(`/api/payments/${paymentId}`);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({ id: paymentId, status: 'pending', orderStatus: 'pending' });
  });

  test('Pix vencido vira expired no banco, com evento registrado (PAG-24)', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    await pool.query(`UPDATE payments SET expires_at = now() - interval '1 minute' WHERE id = $1`, [
      paymentId,
    ]);
    const res = await agent.get(`/api/payments/${paymentId}`);
    expect(res.body.status).toBe('expired');
    expect(res.body.orderStatus).toBe('pending'); // o pedido continua aberto para novo Pix

    const { rows } = await pool.query(
      'SELECT from_status, to_status, source FROM payment_events WHERE payment_id = $1',
      [paymentId],
    );
    expect(rows).toEqual([{ from_status: 'pending', to_status: 'expired', source: 'polling' }]);
  });

  test('o navegador não tem rota para mudar o status (PAG-13)', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    for (const method of ['put', 'patch', 'post']) {
      const res = await agent[method](`/api/payments/${paymentId}`).send({ status: 'approved' });
      expect([403, 404]).toContain(res.status);
    }
    const { rows } = await pool.query('SELECT status FROM payments WHERE id = $1', [paymentId]);
    expect(rows[0].status).toBe('pending');
  });
});

describe('consulta à Pagsmile pelo polling (REQ-20, PAG-34)', () => {
  test('SUCCESS no /trade/query aprova o pedido; consultas seguidas não chamam de novo', async () => {
    const tradeQuery = require('../fixtures/pagsmile/trade-query-200.json');
    const { PAGSMILE_ORIGIN } = require('../helpers/gatewayApp');
    const { agent, paymentId, gatewayPaymentId } = await buy(app, pool, [pix], {
      gateway: 'pagsmile',
    });
    const scope = nock(PAGSMILE_ORIGIN)
      .post('/trade/query')
      .reply(200, {
        ...tradeQuery,
        trade_no: gatewayPaymentId,
        trade_status: 'SUCCESS',
        order_amount: 7.9, // a consulta devolve número (PAG-32)
      });

    const first = await agent.get(`/api/payments/${paymentId}`);
    expect(first.body).toMatchObject({ status: 'approved', orderStatus: 'paid' });
    expect(scope.isDone()).toBe(true);

    // Mais consultas logo em seguida: nenhuma chamada nova (o nock recusaria, a rede está bloqueada).
    for (let i = 0; i < 3; i += 1) {
      expect((await agent.get(`/api/payments/${paymentId}`)).body.status).toBe('approved');
    }
  });
});
