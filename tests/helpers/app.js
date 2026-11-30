// App completo (container real) ligado ao banco de teste, para os testes de integração.
const { loadEnv } = require('../../src/config/env');
const { createLogger } = require('../../src/lib/logger');
const { createContainer } = require('../../src/container');
const { createApp } = require('../../src/app');

function buildTestApp(overrides = {}) {
  const config = loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    SESSION_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres',
    ...overrides,
  });
  const logger = createLogger({ level: process.env.TEST_LOG_LEVEL || 'silent' }); // TEST_LOG_LEVEL=error para depurar
  const container = createContainer(config, { logger });
  const app = createApp({ container, config, logger });
  return { app, container, config };
}

module.exports = { buildTestApp };
