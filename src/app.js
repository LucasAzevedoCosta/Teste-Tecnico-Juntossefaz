// Monta o Express. A ORDEM dos middlewares faz parte da segurança (ARQ-05):
// helmet -> static -> (webhook com corpo bruto, REQ-19) -> parsers -> (sessão, rate limit, CSRF: Dia 2)
// -> rotas -> 404 -> errorHandler.
const path = require('path');
const express = require('express');
const { security } = require('./middlewares/security');
const { httpLogger } = require('./middlewares/httpLogger');
const { notFound } = require('./middlewares/notFound');
const { errorHandler } = require('./middlewares/errorHandler');
const { apiRoutes } = require('./routes/api');
const { webRoutes } = require('./routes/web');
const { formatBRL } = require('./domain/money');

function createApp({ container, config, logger }) {
  const app = express();

  app.disable('x-powered-by');
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  // Atrás do proxy do Render, o IP real e o HTTPS vêm dos cabeçalhos X-Forwarded-* (ADR-020).
  if (config.isProduction) app.set('trust proxy', 1);
  // Disponível em todas as views: <%= formatBRL(product.priceCents) %>
  app.locals.formatBRL = formatBRL;

  app.use(httpLogger(logger));
  app.use(security({ isProduction: config.isProduction }));
  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '7d' }));
  app.use(express.json({ limit: '32kb' }));
  app.use(express.urlencoded({ extended: false, limit: '32kb' }));

  app.use('/api', apiRoutes({ services: container.services }));
  app.use(webRoutes({ services: container.services }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
