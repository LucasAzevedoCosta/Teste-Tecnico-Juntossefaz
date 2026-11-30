// Cabeçalhos de segurança com CSP rígida: JavaScript só do próprio domínio, nada inline (ARQ-07).
const helmet = require('helmet');

function security() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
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
