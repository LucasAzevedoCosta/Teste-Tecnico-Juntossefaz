const fs = require('fs');
const nock = require('nock');
const request = require('supertest');
const { buildGatewayTestApp, blockNetwork } = require('../helpers/gatewayApp');
const { signUp } = require('../helpers/auth');
const {
  resetAndSeed,
  makeStorageDir,
  userIdByEmail,
  createPaidOrder,
} = require('../helpers/fixtures');
const { buy } = require('../helpers/purchase');
const { PRODUCTS } = require('../../db/seeds/data');

const storageDir = makeStorageDir();
const { app, container } = buildGatewayTestApp({ STORAGE_DIR: storageDir });
const pool = container.pool;
const [pix, financas, receitas, javascript] = PRODUCTS.filter((p) => p.active);

beforeAll(async () => {
  blockNetwork();
  await resetAndSeed(pool, storageDir);
});
afterEach(() => nock.cleanAll());
afterAll(async () => {
  nock.enableNetConnect();
  fs.rmSync(storageDir, { recursive: true, force: true });
  await container.close();
});

/** Aprova pelo mesmo caminho do webhook/simulação (PaymentService.applyResult). */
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

describe('Meus pedidos (REQ-16)', () => {
  test('lista títulos, total, status do pedido e do último pagamento, com no-store', async () => {
    const paid = await buy(app, pool, [pix, financas]);
    await approve(paid.paymentId);
    const pending = await buy(app, pool, [receitas], { agent: paid.agent });

    const res = await paid.agent.get('/meus-pedidos');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toContain(pix.title);
    expect(res.text).toContain(financas.title);
    expect(res.text).toContain('R$ 20,80');
    expect(res.text).toContain('Pago');
    expect(res.text).toContain(receitas.title);
    expect(res.text).toContain('Aguardando pagamento');
    expect(res.text).toContain(`href="/pagamento/${pending.paymentId}"`);
  });

  test('só mostra os pedidos do próprio cliente (PAG-19)', async () => {
    await buy(app, pool, [javascript]);
    const { agent } = await signUp(app);
    const res = await agent.get('/meus-pedidos');
    expect(res.text).not.toContain(javascript.title);
    expect(res.text).toContain('Você ainda não fez pedidos');
  });

  test('lista 5 pedidos com no máximo 2 consultas ao banco, sem N+1 (ARQ-10)', async () => {
    const { email } = await signUp(app);
    const userId = await userIdByEmail(pool, email);
    for (const product of [pix, financas, receitas, javascript, pix]) {
      await createPaidOrder(pool, userId, [product.id]);
    }
    const spy = jest.spyOn(pool, 'query');
    const orders = await container.services.account.listOrders(userId);
    expect(orders).toHaveLength(5);
    expect(spy.mock.calls.length).toBeLessThanOrEqual(2);
    spy.mockRestore();
  });

  test('sem login vai para /entrar', async () => {
    const res = await request(app).get('/meus-pedidos');
    expect(res.headers.location).toBe('/entrar?next=%2Fmeus-pedidos');
  });
});

describe('Meus livros e download', () => {
  test('só e-books de pedidos pagos aparecem, com link de download', async () => {
    const paid = await buy(app, pool, [pix]);
    await approve(paid.paymentId);
    await buy(app, pool, [financas], { agent: paid.agent }); // pendente

    const res = await paid.agent.get('/meus-livros');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toContain(pix.title);
    expect(res.text).toContain(`href="/meus-livros/${pix.id}/download"`);
    expect(res.text).not.toContain(financas.title);
  });

  test('pedido pago: baixa o PDF de dentro do STORAGE_DIR (PAG-20)', async () => {
    const paid = await buy(app, pool, [receitas]);
    await approve(paid.paymentId);
    const res = await paid.agent
      .get(`/meus-livros/${receitas.id}/download`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toMatch(
      /attachment; filename="?receitas-rapidas\.pdf"?/,
    );
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('pedido não pago: 403 (PAG-20)', async () => {
    const pending = await buy(app, pool, [javascript]);
    const res = await pending.agent
      .get(`/meus-livros/${javascript.id}/download`)
      .set('Accept', 'application/json');
    expect(res.status).toBe(403);
  });

  test('e-book que o cliente não comprou: 404', async () => {
    const { agent } = await signUp(app);
    const res = await agent
      .get(`/meus-livros/${pix.id}/download`)
      .set('Accept', 'application/json');
    expect(res.status).toBe(404);
  });

  test('tentativa com ../ na URL: 404 (ARQ-23)', async () => {
    const { agent } = await signUp(app);
    for (const url of [
      '/meus-livros/..%2F..%2F..%2Fetc%2Fpasswd/download',
      '/meus-livros/../../package.json/download',
    ]) {
      const res = await agent.get(url).set('Accept', 'application/json');
      expect(res.status).toBe(404);
    }
  });

  test('file_key adulterado no banco não sai de STORAGE_DIR: 404 (ARQ-23)', async () => {
    const paid = await buy(app, pool, [financas]);
    await approve(paid.paymentId);
    await pool.query(`UPDATE products SET file_key = '../../../../etc/passwd' WHERE id = $1`, [
      financas.id,
    ]);
    const res = await paid.agent
      .get(`/meus-livros/${financas.id}/download`)
      .set('Accept', 'application/json');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('root:');
    await pool.query('UPDATE products SET file_key = $2 WHERE id = $1', [
      financas.id,
      financas.fileKey,
    ]);
  });
});
