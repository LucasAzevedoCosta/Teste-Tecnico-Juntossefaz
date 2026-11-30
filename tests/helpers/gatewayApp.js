// App de teste com os dois gateways configurados apontando para hosts falsos, interceptados pelo nock.
const nock = require('nock');
const { buildTestApp } = require('./app');

const JSF_ORIGIN = 'https://jsf.test';
const JSF_PATH = '/gateway/api/v1';
const PAGSMILE_ORIGIN = 'https://pagsmile.test';

function buildGatewayTestApp(overrides = {}) {
  return buildTestApp({
    JSF_API_URL: `${JSF_ORIGIN}${JSF_PATH}`,
    JSF_API_TOKEN: 'token-de-teste',
    PAGSMILE_API_URL: PAGSMILE_ORIGIN,
    PAGSMILE_APP_ID: 'app-teste',
    PAGSMILE_SECURITY_KEY: 'chave-teste',
    PAGSMILE_WEBHOOK_SECRET: 'segredo-webhook-teste',
    ...overrides,
  });
}

/** Bloqueia a internet, mas deixa o supertest falar com o app local. */
function blockNetwork() {
  nock.disableNetConnect();
  nock.enableNetConnect((host) => host.startsWith('127.0.0.1') || host.startsWith('localhost'));
}

module.exports = { buildGatewayTestApp, blockNetwork, JSF_ORIGIN, JSF_PATH, PAGSMILE_ORIGIN };
