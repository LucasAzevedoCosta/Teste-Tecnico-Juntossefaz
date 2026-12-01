// Achados M1 e M2 da revisão de segurança: polling não pode estourar o rate limit geral, e
// requisições sem cookie (health check, API) não podem criar sessões no banco.
const fs = require('fs');
const nock = require('nock');
const request = require('supertest');
const { buildGatewayTestApp, blockNetwork } = require('../helpers/gatewayApp');
const { resetAndSeed } = require('../helpers/fixtures');
const { buy } = require('../helpers/purchase');
const { PRODUCTS } = require('../../db/seeds/data');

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

const sessions = async () => (await pool.query('SELECT count(*)::int AS n FROM session')).rows[0].n;

describe('sessões só quando necessárias (M2)', () => {
  test('GET /api/health sem cookie não cria sessão nem devolve Set-Cookie', async () => {
    await request(app).get('/'); // garante que a tabela session existe
    const before = await sessions();
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).get('/api/health');
      expect(res.headers['set-cookie']).toBeUndefined();
    }
    expect(await sessions()).toBe(before);
  });

  test('a API sem login responde 401 sem criar sessão', async () => {
    const before = await sessions();
    const res = await request(app).get('/api/payments/5e1b0000-0000-4000-8000-000000000001');
    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await sessions()).toBe(before);
  });

  test('páginas HTML continuam criando a sessão (precisam do token CSRF)', async () => {
    const res = await request(app).get('/').set('Accept', 'text/html');
    expect(res.headers['set-cookie'].some((c) => c.startsWith('estante.sid='))).toBe(true);
  });
});

describe('polling e rate limit (M1)', () => {
  test('320 consultas de status seguidas (mais de 15 min de polling) não recebem 429', async () => {
    const { agent, paymentId } = await buy(app, pool, [pix]);
    for (let i = 0; i < 320; i += 1) {
      const res = await agent.get(`/api/payments/${paymentId}`);
      if (res.status !== 200) throw new Error(`consulta ${i + 1} recebeu ${res.status}`);
    }
    const page = await agent.get('/').set('Accept', 'text/html');
    expect(page.status).toBe(200);
    // Teste longo por natureza (320 requisições): na CI, com --coverage, passa dos 5 s padrão
    // do Jest. Tempo limite próprio (ARQ-30).
  }, 30_000);
});
