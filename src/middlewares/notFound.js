const { NotFoundError } = require('../errors');

// Nenhuma rota respondeu: vira 404 e segue para o errorHandler.
function notFound(_req, _res, next) {
  next(new NotFoundError('Página não encontrada.'));
}

module.exports = { notFound };
