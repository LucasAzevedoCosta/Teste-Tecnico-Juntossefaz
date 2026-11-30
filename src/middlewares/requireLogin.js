const { UnauthorizedError } = require('../errors');

// Rotas de conta e pagamento: sem login, páginas vão para /entrar (e voltam depois);
// a API responde 401 em JSON.
function requireLogin(req, res, next) {
  if (req.session.user) return next();
  if (req.originalUrl.startsWith('/api') || req.method !== 'GET') {
    return next(new UnauthorizedError());
  }
  res.redirect(`/entrar?next=${encodeURIComponent(req.originalUrl)}`);
}

module.exports = { requireLogin };
