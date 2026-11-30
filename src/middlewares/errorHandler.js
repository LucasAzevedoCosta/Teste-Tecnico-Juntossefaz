// Último middleware: transforma qualquer erro numa resposta amigável, em HTML ou JSON.
// O detalhe técnico (stack, mensagem interna) fica só no log, nunca na resposta.
const { AppError } = require('../errors');

const GENERIC_MESSAGE = 'Algo deu errado do nosso lado. Tente de novo em instantes.';

// Erros do body-parser do Express (JSON malformado, corpo grande demais) já trazem status 4xx.
function toResponse(err) {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message, fields: err.fields };
  }
  if (err.type === 'entity.too.large') {
    return {
      status: 413,
      code: 'payload_too_large',
      message: 'Os dados enviados são grandes demais.',
    };
  }
  if (Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
    return { status: err.status, code: 'request_error', message: 'Requisição inválida.' };
  }
  return { status: 500, code: 'internal_error', message: GENERIC_MESSAGE };
}

function errorHandler(err, req, res, _next) {
  const { status, code, message, fields } = toResponse(err);
  const log = req.log ?? console;
  if (status >= 500) log.error({ err }, 'erro ao processar a requisição');
  else log.warn({ code, status }, message);

  if (err.retryAfter) res.set('Retry-After', String(err.retryAfter));
  if (res.headersSent) return;

  const body = {
    error: {
      code,
      message,
      requestId: req.id,
      ...(fields && Object.keys(fields).length && { fields }),
    },
  };
  res.status(status);

  // A API sempre responde JSON; as páginas respondem HTML para o navegador.
  if (req.originalUrl.startsWith('/api')) return res.json(body);
  res.format({
    html: () => res.render('pages/erro', { status, message, fields, requestId: req.id }),
    default: () => res.json(body),
  });
}

module.exports = { errorHandler };
