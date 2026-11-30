// Área interna. Toda rota exige login e uma permissão específica (nunca nome de papel).
const express = require('express');
const { requireLogin } = require('../middlewares/requireLogin');
const { requirePermission } = require('../middlewares/requirePermission');
const { adminController } = require('../controllers/adminController');

function adminRoutes({ services }) {
  const router = express.Router();
  const admin = adminController({ admin: services.admin });
  const can = (permission) => requirePermission(permission, { admin: services.admin });

  router.use(requireLogin);
  router.get('/pedidos', can('orders:read'), admin.orders);
  router.post('/pedidos/:id/reembolso', can('orders:refund'), admin.refund);

  return router;
}

module.exports = { adminRoutes };
