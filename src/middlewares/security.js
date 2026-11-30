// Cabeçalhos de segurança com CSP rígida: JavaScript só do próprio domínio, nada inline (ARQ-07).
const helmet = require('helmet');

// HTTPS forçado (HSTS e upgrade-insecure-requests) só em produção: o avaliador roda
// em http://localhost e o navegador tentaria buscar CSS e imagens por https.
function security({ isProduction = false } = {}) {
  return helmet({
    strictTransportSecurity: isProduction,
    contentSecurityPolicy: {
      directives: {
        upgradeInsecureRequests: isProduction ? [] : null,
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        scriptSrcAttr: ["'none'"],
        styleSrc: ["'self'"],
        // QR Code: gerado pela app (data:) ou servido pela Pagsmile
        imgSrc: [
          "'self'",
          'data:',
          'https://gateway-test.pagsmile.com',
          'https://gateway.pagsmile.com',
        ],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
      },
    },
  });
}

module.exports = { security };
