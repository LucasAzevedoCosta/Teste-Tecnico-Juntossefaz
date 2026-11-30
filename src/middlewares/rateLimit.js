// Limites de requisições: um geral e outros menores no login e no checkout.
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { AppError } = require('../errors');

const ONE_MINUTE = 60 * 1000;

// Estoura o limite: vira erro 429 e segue para o errorHandler (HTML ou JSON).
const tooMany = (message) => (_req, _res, next) => next(new AppError(429, 'rate_limited', message));

function createRateLimiters() {
  const common = { standardHeaders: 'draft-8', legacyHeaders: false };
  return {
    general: rateLimit({
      ...common,
      windowMs: 15 * ONE_MINUTE,
      limit: 300,
      handler: tooMany('Muitas requisições. Aguarde alguns minutos.'),
    }),
    // Por IP + e-mail: 5 tentativas por minuto para a mesma conta (PAG-44).
    login: rateLimit({
      ...common,
      windowMs: ONE_MINUTE,
      limit: 5,
      keyGenerator: (req) =>
        `${ipKeyGenerator(req.ip)}:${String(req.body?.email ?? '')
          .trim()
          .toLowerCase()}`,
      handler: tooMany('Muitas tentativas de login. Aguarde um minuto e tente de novo.'),
    }),
    // Por usuário logado: evita gerar dezenas de Pix por minuto.
    checkout: rateLimit({
      ...common,
      windowMs: ONE_MINUTE,
      limit: 10,
      keyGenerator: (req) => req.session?.user?.id ?? ipKeyGenerator(req.ip),
      handler: tooMany('Muitas tentativas de pagamento. Aguarde um minuto.'),
    }),
  };
}

module.exports = { createRateLimiters };
