// Documentação da API: openapi/openapi.yaml em JSON (/api-docs.json) e no Swagger UI (/api-docs).
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yaml');

const SPEC_FILE = path.join(__dirname, '..', '..', 'openapi', 'openapi.yaml');

function docsRoutes() {
  const spec = YAML.parse(fs.readFileSync(SPEC_FILE, 'utf8'));
  const router = express.Router();

  router.get('/api-docs.json', (_req, res) => res.json(spec));

  // O Swagger UI usa blocos <style> próprios: só aqui os estilos inline são liberados.
  // Scripts continuam só do próprio domínio (script-src 'self').
  const docsCsp = helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      upgradeInsecureRequests: null,
    },
  });
  router.use(
    '/api-docs',
    docsCsp,
    swaggerUi.serve,
    swaggerUi.setup(spec, { customSiteTitle: 'Estante Pix API' }),
  );
  return router;
}

module.exports = { docsRoutes };
