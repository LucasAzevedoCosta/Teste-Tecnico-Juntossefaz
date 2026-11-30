// Log de cada requisição com um requestId, que também volta no cabeçalho X-Request-Id
// e na resposta de erro, para achar o log certo a partir do que o usuário viu.
const { randomUUID } = require('crypto');
const pinoHttp = require('pino-http');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function httpLogger(logger) {
  return pinoHttp({
    logger,
    genReqId(req, res) {
      const incoming = req.headers['x-request-id'];
      // Só aceita um id vindo de fora se for um UUID, para ninguém injetar texto no log.
      const id = typeof incoming === 'string' && UUID.test(incoming) ? incoming : randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    customLogLevel(_req, res, err) {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
  });
}

module.exports = { httpLogger };
