// Montado em app.js ANTES do parser de JSON e da sessão (ARQ-05): express.raw entrega o corpo
// como Buffer para conferir a assinatura, e o gateway não recebe cookie nem precisa de CSRF.
const express = require('express');
const { webhookController } = require('../controllers/webhookController');

function webhookRoutes({ services }) {
  const router = express.Router();
  const webhook = webhookController({ payments: services.payments });
  router.post(
    '/pagsmile',
    express.raw({ type: 'application/json', limit: '32kb' }),
    webhook.pagsmile,
  );
  return router;
}

module.exports = { webhookRoutes };
