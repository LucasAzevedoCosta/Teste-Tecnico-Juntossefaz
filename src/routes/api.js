const express = require('express');
const { healthController } = require('../controllers/healthController');

function apiRoutes({ services }) {
  const router = express.Router();
  const health = healthController({ health: services.health });

  router.get('/health', health.show);

  return router;
}

module.exports = { apiRoutes };
