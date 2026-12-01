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
      // O polling da página do Pix (a cada 3 s, por até 2 h) estouraria 300/15 min. Ele exige
      // login e a consulta ao gateway já é limitada a 15 s; por isso não conta aqui (achado M1).
      skip: (req) =>
        req.method === 'GET' && req.path.startsWith('/api/payments/') && Boolean(req.session?.user),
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
    // Cadastro tem limite próprio, por IP: não pode gastar as tentativas de login de um e-mail.
    signUp: rateLimit({
      ...common,
      windowMs: 60 * ONE_MINUTE,
      limit: 20,
      handler: tooMany('Muitos cadastros a partir desta rede. Aguarde um pouco e tente de novo.'),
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
