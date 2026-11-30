const express = require('express');
const { healthController } = require('../controllers/healthController');
const { paymentController } = require('../controllers/paymentController');
const { requireLogin } = require('../middlewares/requireLogin');

function apiRoutes({ services, gateways, config }) {
  const router = express.Router();
  const health = healthController({ health: services.health });

  router.get('/health', health.show);

  // Polling da página do Pix: só leitura do banco (PAG-13).
  const payment = paymentController({ payments: services.payments, gateways, config });
  router.get('/payments/:id', requireLogin, payment.status);

  return router;
}

module.exports = { apiRoutes };
