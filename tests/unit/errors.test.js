// errorHandler único: o mesmo erro vira JSON padrão ou página amigável (REQ-18).
const request = require('supertest');
const { MemoryStore } = require('express-session');
const { createApp } = require('../../src/app');
const { loadEnv } = require('../../src/config/env');
const { createLogger } = require('../../src/lib/logger');
const {
  ValidationError,
  ForbiddenError,
  ConflictError,
  GatewayError,
} = require('../../src/errors');

const logger = createLogger({ level: 'silent' });
const base = { DATABASE_URL: 'postgres://x@db/x', SESSION_SECRET: 'a'.repeat(32) };

// Container falso: o catálogo (página HTML) lança o erro que o teste quiser.
function appThrowing(err, env = {}) {
  const services = {
    health: { check: async () => ({ status: 'ok', app: 'ok', db: 'ok', gateways: {} }) },
    catalog: {
      list: async () => {
        throw err;
      },
    },
  };
  // Em produção o app exige um sessionStore; aqui basta um em memória.
  const container = { services, sessionStore: new MemoryStore() };
  return createApp({ container, config: loadEnv({ ...base, ...env }), logger });
}

describe('errorHandler (REQ-18)', () => {
  test.each([
    [new ValidationError('Confira os campos.', { cpf: 'CPF inválido' }), 422, 'validation_error'],
    [new ForbiddenError(), 403, 'forbidden'],
    [new ConflictError('Já existe.'), 409, 'conflict'],
    [
      new GatewayError('Indisponível.', { status: 503, code: 'gateway_unavailable' }),
      503,
      'gateway_unavailable',
    ],
    [new GatewayError('Falhou.', { status: 502, code: 'gateway_error' }), 502, 'gateway_error'],
  ])('%p responde %i em JSON padrão', async (err, status, code) => {
    const res = await request(appThrowing(err)).get('/').set('Accept', 'application/json');
    expect(res.status).toBe(status);
    expect(res.body.error).toMatchObject({ code, message: err.message });
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  test('ValidationError traz as mensagens por campo no JSON', async () => {
    const err = new ValidationError('Confira os campos.', {
      cpf: 'CPF inválido',
      email: 'E-mail inválido',
    });
    const res = await request(appThrowing(err)).get('/').set('Accept', 'application/json');
    expect(res.body.error.fields).toEqual({ cpf: 'CPF inválido', email: 'E-mail inválido' });
  });

  test('o mesmo erro em HTML vira página amigável com as mensagens por campo (ARQ-22)', async () => {
    const err = new ValidationError('Confira os campos.', { cpf: 'CPF inválido' });
    const res = await request(appThrowing(err)).get('/').set('Accept', 'text/html');
    expect(res.status).toBe(422);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.text).toContain('Confira os campos.');
    expect(res.text).toContain('CPF inválido');
  });

  test('GatewayError com retryAfter envia o cabeçalho Retry-After', async () => {
    const err = new GatewayError('Aguarde.', {
      status: 503,
      code: 'gateway_rate_limited',
      retryAfter: 30,
    });
    const res = await request(appThrowing(err)).get('/').set('Accept', 'application/json');
    expect(res.headers['retry-after']).toBe('30');
  });

  describe('em produção, erro inesperado não expõe detalhes (ARQ-24)', () => {
    const boom = new Error('falha interna: tabela secreta xyz');
    const prod = { NODE_ENV: 'production' };

    test('JSON genérico, sem mensagem interna nem stack', async () => {
      const res = await request(appThrowing(boom, prod)).get('/').set('Accept', 'application/json');
      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('internal_error');
      expect(res.text).not.toContain('tabela secreta');
      expect(res.text).not.toMatch(/at .+\.js:\d+/);
    });

    test('página HTML genérica com o código do atendimento (requestId)', async () => {
      const res = await request(appThrowing(boom, prod)).get('/').set('Accept', 'text/html');
      expect(res.status).toBe(500);
      expect(res.text).not.toContain('tabela secreta');
      expect(res.text).not.toMatch(/at .+\.js:\d+/);
      expect(res.text).toContain(res.headers['x-request-id']);
    });
  });
});
