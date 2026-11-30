// Documentação da API (REQ-23): openapi/openapi.yaml servido em /api-docs (Swagger UI).
const request = require('supertest');
const { createApp } = require('../../src/app');
const { loadEnv } = require('../../src/config/env');
const { createLogger } = require('../../src/lib/logger');

const app = createApp({
  container: {
    services: {
      health: { check: async () => ({ status: 'ok', app: 'ok', db: 'ok', gateways: {} }) },
    },
  },
  config: loadEnv({ DATABASE_URL: 'postgres://x@db/x', SESSION_SECRET: 'a'.repeat(32) }),
  logger: createLogger({ level: 'silent' }),
});

describe('documentação da API (REQ-23)', () => {
  let spec;
  beforeAll(async () => {
    const res = await request(app).get('/api-docs.json');
    expect(res.status).toBe(200);
    spec = res.body;
  });

  test('é OpenAPI 3 com título e servidor local', () => {
    expect(spec.openapi).toMatch(/^3\./);
    expect(spec.info.title).toContain('Estante Pix');
    expect(spec.servers[0].url).toBe('http://localhost:3000');
  });

  test.each([
    ['get', '/api/health'],
    ['get', '/api/payments/{id}'],
    ['post', '/api/webhooks/pagsmile'],
    ['get', '/carrinho'],
    ['post', '/carrinho/{productId}'],
    ['post', '/carrinho/{productId}/remover'],
    ['post', '/checkout'],
    ['post', '/pagamento/{id}/simular'],
    ['post', '/pagamento/{id}/novo-pix'],
    ['get', '/meus-livros/{productId}/download'],
    ['post', '/admin/pedidos/{id}/reembolso'],
  ])('documenta %s %s com respostas de sucesso e de erro', (method, path) => {
    const operation = spec.paths[path]?.[method];
    expect(operation).toBeDefined();
    const codes = Object.keys(operation.responses);
    expect(codes.some((c) => c.startsWith('2'))).toBe(true);
    if (path !== '/api/health') expect(codes.some((c) => /^[45]/.test(c))).toBe(true);
  });

  test('o formato de erro padrão está documentado', () => {
    const error = spec.components.schemas.Error;
    expect(error.properties.error.properties).toHaveProperty('code');
    expect(error.properties.error.properties).toHaveProperty('requestId');
  });

  test('exemplos usam valores do sandbox', () => {
    const text = JSON.stringify(spec);
    expect(text).toContain('SIMULATED_PIX_NOT_PAYABLE');
    expect(text).toContain('PROCESSING');
  });

  test('o Swagger UI abre em /api-docs/ sem script inline', async () => {
    const res = await request(app).get('/api-docs/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
    expect(res.text).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
    const csp = res.headers['content-security-policy'];
    expect(csp).toMatch(/script-src 'self'(;|$)/);
  });

  test('fora de /api-docs a CSP continua sem unsafe-inline', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['content-security-policy']).not.toContain('unsafe-inline');
  });
});
