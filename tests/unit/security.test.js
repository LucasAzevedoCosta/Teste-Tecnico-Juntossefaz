// Segurança transversal (REQ-17): sessão, CSRF, rate limit e ordem dos middlewares.
const express = require('express');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { loadEnv } = require('../../src/config/env');
const { createLogger } = require('../../src/lib/logger');
const { createRateLimiters } = require('../../src/middlewares/rateLimit');
const { errorHandler } = require('../../src/middlewares/errorHandler');
const { getCsrf } = require('../helpers/csrf');

const logger = createLogger({ level: 'silent' });
const base = { DATABASE_URL: 'postgres://x@db/x', SESSION_SECRET: 'a'.repeat(32) };

function buildApp(env = {}) {
  const services = {
    health: { check: async () => ({ status: 'ok', app: 'ok', db: 'ok', gateways: {} }) },
    catalog: {
      list: async () => ({
        items: [],
        pagination: { page: 1, totalPages: 1, total: 0, hasPrevious: false, hasNext: false },
      }),
    },
  };
  // Sem sessionStore no container falso: o app usa a memória (só fora de produção).
  return createApp({ container: { services }, config: loadEnv({ ...base, ...env }), logger });
}

describe('CSRF (PAG-28)', () => {
  test('POST de formulário sem token recebe 403', async () => {
    const res = await request(buildApp())
      .post('/carrinho/qualquer')
      .type('form')
      .send({})
      .set('Accept', 'application/json');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('csrf_invalid');
  });

  test('POST com token errado recebe 403', async () => {
    const agent = request.agent(buildApp());
    await getCsrf(agent);
    const res = await agent
      .post('/carrinho/qualquer')
      .type('form')
      .send({ _csrf: 'f'.repeat(64) })
      .set('Accept', 'application/json');
    expect(res.status).toBe(403);
  });

  test('token certo no formulário passa pelo CSRF (aqui cai no 404, rota inexistente)', async () => {
    const agent = request.agent(buildApp());
    const token = await getCsrf(agent);
    const res = await agent
      .post('/rota-inexistente')
      .type('form')
      .send({ _csrf: token })
      .set('Accept', 'application/json');
    expect(res.status).toBe(404);
  });

  test('token certo no cabeçalho X-CSRF-Token também vale (fetch do navegador)', async () => {
    const agent = request.agent(buildApp());
    const token = await getCsrf(agent);
    const res = await agent
      .post('/rota-inexistente')
      .set('X-CSRF-Token', token)
      .set('Accept', 'application/json');
    expect(res.status).toBe(404);
  });

  test('webhook não exige CSRF, tem assinatura própria (ARQ-05)', async () => {
    const res = await request(buildApp())
      .post('/api/webhooks/pagsmile')
      .set('Content-Type', 'application/json')
      .send('{}');
    expect(res.status).not.toBe(403);
  });
});

describe('cookie de sessão (PAG-43)', () => {
  test('HttpOnly e SameSite=Lax; sem Secure em desenvolvimento', async () => {
    const res = await request(buildApp()).get('/').set('Accept', 'text/html');
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('estante.sid='));
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).not.toMatch(/Secure/);
  });

  test('Secure em produção, atrás do proxy HTTPS do Render', async () => {
    const app = createApp({
      container: {
        services: {
          health: { check: async () => ({}) },
          catalog: {
            list: async () => ({
              items: [],
              pagination: { page: 1, totalPages: 1, total: 0 },
            }),
          },
        },
        sessionStore: new (require('express-session').MemoryStore)(),
      },
      config: loadEnv({ ...base, NODE_ENV: 'production' }),
      logger,
    });
    const res = await request(app)
      .get('/')
      .set('X-Forwarded-Proto', 'https')
      .set('Accept', 'text/html');
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('estante.sid='));
    expect(cookie).toMatch(/Secure/);
  });

  test('em produção o app recusa sessão em memória (ARQ-25)', () => {
    expect(() =>
      createApp({
        container: { services: {} },
        config: loadEnv({ ...base, NODE_ENV: 'production' }),
        logger,
      }),
    ).toThrow(/sessionStore/);
  });
});

describe('rate limit', () => {
  function tinyApp(limiter) {
    const app = express();
    app.use(express.urlencoded({ extended: false }));
    app.post('/entrar', limiter, (_req, res) => res.send('ok'));
    app.use(errorHandler);
    return app;
  }

  test('login: a 6ª tentativa do mesmo e-mail em 1 minuto recebe 429 (PAG-44)', async () => {
    const app = tinyApp(createRateLimiters().login);
    for (let i = 0; i < 5; i += 1) {
      const ok = await request(app).post('/entrar').type('form').send({ email: 'a@x.com' });
      expect(ok.status).toBe(200);
    }
    const blocked = await request(app)
      .post('/entrar')
      .type('form')
      .send({ email: 'A@X.com' })
      .set('Accept', 'application/json');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('rate_limited');
  });

  test('o limite geral envia os cabeçalhos RateLimit padrão', async () => {
    const res = await request(buildApp()).get('/api/health');
    expect(res.headers['ratelimit-policy']).toBeDefined();
  });
});
