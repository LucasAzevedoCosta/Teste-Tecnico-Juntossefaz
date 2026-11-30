// Proteção CSRF com token próprio guardado na sessão (synchronizer token, PAG-28).
// Toda página recebe o token; todo POST precisa devolvê-lo (campo _csrf ou cabeçalho X-CSRF-Token).
// Outro site até consegue fazer o navegador enviar um POST, mas não consegue ler o token.
const { randomBytes, timingSafeEqual } = require('crypto');
const { ForbiddenError } = require('../errors');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Token da sessão; cria um na primeira vez. */
function csrfToken(req) {
  if (!req.session.csrfToken) req.session.csrfToken = randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

function sameToken(sent, expected) {
  if (typeof sent !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b); // comparação em tempo constante
}

function csrfProtection(req, _res, next) {
  // O webhook da Pagsmile não tem sessão: ele é protegido pela assinatura HMAC (REQ-19).
  if (SAFE_METHODS.has(req.method) || req.path.startsWith('/api/webhooks/')) return next();

  const sent = req.body?._csrf ?? req.get('x-csrf-token');
  if (!sameToken(sent, req.session?.csrfToken)) {
    const err = new ForbiddenError(
      'Sua sessão expirou ou o formulário ficou desatualizado. Recarregue a página e tente de novo.',
    );
    err.code = 'csrf_invalid';
    return next(err);
  }
  next();
}

module.exports = { csrfProtection, csrfToken };
