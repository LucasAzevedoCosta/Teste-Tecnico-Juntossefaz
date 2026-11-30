// Páginas HTML (EJS). Rotas em português na URL.
const express = require('express');
const { catalogController } = require('../controllers/catalogController');

function webRoutes({ services }) {
  const router = express.Router();
  const catalog = catalogController({ catalog: services.catalog });

  router.get('/', catalog.index);
  router.get('/catalogo', catalog.index);
  router.get('/produto/:id', catalog.show);

  return router;
}

module.exports = { webRoutes };
