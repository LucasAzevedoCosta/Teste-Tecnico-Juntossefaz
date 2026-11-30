// A rota de simulação depende só de PAYMENT_SIMULATION_ENABLED, nunca do NODE_ENV (PAG-29, ADR-021).
const request = require('supertest');
const { MemoryStore } = require('express-session');
const { createApp } = require('../../src/app');
const { loadEnv } = require('../../src/config/env');
const { createLogger } = require('../../src/lib/logger');
const { csrfFrom } = require('../helpers/csrf');

const logger = createLogger({ level: 'silent' });
const ID = '5e1b0000-0000-4000-8000-000000000001';

function prodApp(simulation) {
  const services = {
    health: { check: async () => ({}) },
    catalog: {
      list: async () => ({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } }),
    },
  };
  const gateways = { available: () => [] };
  const config = loadEnv({
    DATABASE_URL: 'postgres://x@db/x',
    SESSION_SECRET: 'a'.repeat(32),
    NODE_ENV: 'production',
    PAYMENT_SIMULATION_ENABLED: simulation,
  });
  return createApp({
    container: { services, gateways, sessionStore: new MemoryStore() },
    config,
    logger,
  });
}

/** Em produção o cookie é Secure: simulamos o proxy HTTPS do Render e levamos o cookie à mão. */
async function postSimulate(app) {
  const page = await request(app)
    .get('/')
    .set('X-Forwarded-Proto', 'https')
    .set('Accept', 'text/html');
  const cookie = page.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ');
  return request(app)
    .post(`/pagamento/${ID}/simular`)
    .set('X-Forwarded-Proto', 'https')
    .set('Cookie', cookie)
    .set('Accept', 'application/json')
    .send({ _csrf: csrfFrom(page.text), outcome: 'approve' });
}

describe('rota de simulação (PAG-29)', () => {
  test("NODE_ENV=production com 'true': a rota existe (pede login: 401)", async () => {
    const res = await postSimulate(prodApp('true'));
    expect(res.status).toBe(401);
  });

  test("NODE_ENV=production com 'false': a rota não existe (404)", async () => {
    const res = await postSimulate(prodApp('false'));
    expect(res.status).toBe(404);
  });
});
