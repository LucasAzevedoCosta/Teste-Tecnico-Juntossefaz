// O app Express montado com um container falso: sem banco e sem rede.
const request = require('supertest');
const { MemoryStore } = require('express-session');
const { createApp } = require('../../src/app');
const { loadEnv } = require('../../src/config/env');
const { createLogger } = require('../../src/lib/logger');
const { NotFoundError } = require('../../src/errors');

const config = loadEnv({ DATABASE_URL: 'postgres://x@db/x', SESSION_SECRET: 'a'.repeat(32) });
const logger = createLogger({ level: 'silent' });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function buildApp(
  health = { check: async () => ({ status: 'ok', app: 'ok', db: 'ok', gateways: {} }) },
) {
  return createApp({ container: { services: { health } }, config, logger });
}

describe('app: requestId, segurança e erros', () => {
  test('toda resposta traz X-Request-Id gerado pelo servidor', async () => {
    const res = await request(buildApp()).get('/api/health');
    expect(res.headers['x-request-id']).toMatch(UUID);
  });

  test('reaproveita um X-Request-Id válido enviado pelo cliente', async () => {
    const id = '0b5d1c1e-3b0a-4c55-9a3e-1f2d3c4b5a69';
    const res = await request(buildApp()).get('/api/health').set('X-Request-Id', id);
    expect(res.headers['x-request-id']).toBe(id);
  });

  test('troca um X-Request-Id inválido por um novo', async () => {
    const res = await request(buildApp()).get('/api/health').set('X-Request-Id', '<script>');
    expect(res.headers['x-request-id']).toMatch(UUID);
  });

  test('CSP sem unsafe-inline para scripts (ARQ-07)', async () => {
    const res = await request(buildApp()).get('/api/health');
    const csp = res.headers['content-security-policy'];
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("script-src-attr 'none'");
    expect(csp).not.toContain('unsafe-inline');
  });

  test('fora de produção não força HTTPS (o avaliador roda em http://localhost)', async () => {
    const res = await request(buildApp()).get('/api/health');
    expect(res.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
    expect(res.headers['strict-transport-security']).toBeUndefined();
  });

  test('em produção força HTTPS (Render) com HSTS e upgrade-insecure-requests', async () => {
    const prodConfig = loadEnv({
      DATABASE_URL: 'postgres://x@db/x',
      SESSION_SECRET: 'a'.repeat(32),
      NODE_ENV: 'production',
    });
    const health = { check: async () => ({ status: 'ok', app: 'ok', db: 'ok', gateways: {} }) };
    const container = { services: { health }, sessionStore: new MemoryStore() };
    const app = createApp({ container, config: prodConfig, logger });
    const res = await request(app).get('/api/health');
    expect(res.headers['content-security-policy']).toContain('upgrade-insecure-requests');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=/);
  });

  test('GET /api/health responde 200 com o banco ok', async () => {
    const res = await request(buildApp()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ app: 'ok', db: 'ok' });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  test('GET /api/health responde 503 com o banco fora', async () => {
    const res = await request(
      buildApp({
        check: async () => ({ status: 'degraded', app: 'ok', db: 'error', gateways: {} }),
      }),
    ).get('/api/health');
    expect(res.status).toBe(503);
  });

  test('rota inexistente da API: 404 em JSON com requestId', async () => {
    const res = await request(buildApp()).get('/api/nao-existe');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: 'not_found' });
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  test('rota inexistente de página: 404 em HTML', async () => {
    const res = await request(buildApp()).get('/pagina-que-nao-existe').set('Accept', 'text/html');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.text).toContain('Página não encontrada');
  });

  test('erro inesperado vira 500 genérico, sem mensagem interna nem stack (ARQ-06)', async () => {
    const res = await request(
      buildApp({
        check: async () => {
          throw new Error('senha do banco: hunter2');
        },
      }),
    ).get('/api/health');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('internal_error');
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
    expect(JSON.stringify(res.body)).not.toContain('at ');
  });

  test('erro conhecido mantém status e mensagem amigável', async () => {
    const res = await request(
      buildApp({
        check: async () => {
          throw new NotFoundError('Pedido não encontrado.');
        },
      }),
    ).get('/api/health');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Pedido não encontrado.');
  });

  test('JSON malformado responde 400, e não 500', async () => {
    const res = await request(buildApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"quebrado":');
    expect(res.status).toBe(400);
  });

  test('corpo acima de 32 KB responde 413', async () => {
    const res = await request(buildApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ x: 'a'.repeat(40 * 1024) }));
    expect(res.status).toBe(413);
  });
});
