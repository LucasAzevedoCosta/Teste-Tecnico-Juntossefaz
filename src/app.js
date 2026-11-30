// Monta o Express. A ORDEM dos middlewares faz parte da segurança (ARQ-05):
// helmet -> static -> webhook com corpo bruto (REQ-19) -> parsers (32 KB) -> sessão -> rate limit
// -> CSRF -> variáveis das views -> rotas -> 404 -> errorHandler.
const path = require('path');
const express = require('express');
const { security } = require('./middlewares/security');
const { httpLogger } = require('./middlewares/httpLogger');
const { sessionMiddleware } = require('./middlewares/session');
const { createRateLimiters } = require('./middlewares/rateLimit');
const { csrfProtection } = require('./middlewares/csrf');
const { viewLocals } = require('./middlewares/viewLocals');
const { affiliateRef } = require('./middlewares/affiliateRef');
const { notFound } = require('./middlewares/notFound');
const { errorHandler } = require('./middlewares/errorHandler');
const { apiRoutes } = require('./routes/api');
const { webRoutes } = require('./routes/web');
const { webhookRoutes } = require('./routes/webhooks');
const { adminRoutes } = require('./routes/admin');
const { docsRoutes } = require('./routes/docs');
const { formatBRL } = require('./domain/money');

function createApp({ container, config, logger }) {
  const app = express();
  const limiters = createRateLimiters();

  app.disable('x-powered-by');
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  // Atrás do proxy do Render, o IP real e o HTTPS vêm dos cabeçalhos X-Forwarded-* (ADR-020).
  if (config.isProduction) app.set('trust proxy', 1);
  // Disponível em todas as views: <%= formatBRL(product.priceCents) %>
  app.locals.formatBRL = formatBRL;

  app.use(httpLogger(logger)); // requestId e log de cada requisição
  app.use(security({ isProduction: config.isProduction })); // 1. helmet + CSP
  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '7d' })); // 2.
  app.use(docsRoutes()); // documentação da API (sem sessão)
  // 3. webhook com corpo bruto, antes do parser de JSON e da sessão
  app.use('/api/webhooks', webhookRoutes({ services: container.services }));
  app.use(express.json({ limit: '32kb' })); // 4.
  app.use(express.urlencoded({ extended: false, limit: '32kb' }));
  app.use(sessionMiddleware({ store: container.sessionStore, config })); // 5.
  app.use(limiters.general); // 6.
  app.use(csrfProtection); // 7.
  app.use(affiliateRef({ config })); // 8. ?ref= do link de afiliado
  app.use(viewLocals({ config, cart: container.services.cart })); // 9.

  const deps = { services: container.services, gateways: container.gateways, config, limiters };
  app.use('/api', apiRoutes(deps)); // 9.
  app.use(webRoutes(deps));
  app.use('/admin', adminRoutes(deps)); // permissão checada em cada rota interna

  app.use(notFound); // 10.
  app.use(errorHandler); // 11.
  return app;
}

module.exports = { createApp };
