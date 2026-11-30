// Ponto de entrada: valida a configuração, monta as dependências e sobe o HTTP.
require('dotenv').config({ quiet: true }); // no Docker as variáveis já vêm do compose; o .env é opcional
const { loadEnv, ConfigError } = require('./config/env');
const { createLogger } = require('./lib/logger');
const { createContainer } = require('./container');
const { createApp } = require('./app');

function start() {
  let config;
  try {
    config = loadEnv();
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(err.message);
      process.exit(1);
    }
    throw err;
  }

  const logger = createLogger({ level: config.logLevel, pretty: !config.isProduction });
  const container = createContainer(config, { logger });
  const app = createApp({ container, config, logger });

  const server = app.listen(config.port, () => {
    logger.info(`Estante Pix rodando em ${config.appBaseUrl} (porta ${config.port})`);
  });

  // Encerramento limpo (docker stop / deploy no Render): para de aceitar conexões e fecha o banco.
  const shutdown = (signal) => {
    logger.info(`${signal} recebido, encerrando...`);
    server.close(async () => {
      await container.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
