// Achado M3 da revisão de segurança: o GatewayError guardava o erro do axios em "cause", e o
// serializer do pino gravava config.headers.Authorization e o corpo (com CPF) no log.
const { Writable } = require('stream');
const { createLogger } = require('../../../src/lib/logger');
const { errorHandler } = require('../../../src/middlewares/errorHandler');
const JuntosSeFazGateway = require('../../../src/gateways/JuntosSeFazGateway');
const PagsmileGateway = require('../../../src/gateways/PagsmileGateway');

function memoryLogger() {
  const lines = [];
  const destination = new Writable({
    write(chunk, _enc, cb) {
      lines.push(chunk.toString());
      cb();
    },
  });
  return { logger: createLogger({ level: 'info', destination }), output: () => lines.join('') };
}

// Erro no formato do axios: com a requisição original (cabeçalhos e corpo) e a resposta.
function axiosError({ status, authorization, data }) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    code: 'ERR_BAD_RESPONSE',
    config: { headers: { Authorization: authorization }, data: JSON.stringify(data) },
    request: { _header: `POST / HTTP/1.1\r\nAuthorization: ${authorization}` },
    response: { status, data: { error: 'request_error' }, headers: {} },
  });
}

function runErrorHandler(err, logger) {
  const req = { log: logger, id: 'req-1', originalUrl: '/api/x' };
  const res = {
    headersSent: false,
    set: () => res,
    status: () => res,
    json: () => res,
  };
  errorHandler(err, req, res, () => {});
}

describe('GatewayError no log não carrega segredos (M3, PAG-18)', () => {
  test('Juntos Se Faz: o token Bearer não aparece no log do errorHandler', () => {
    const { logger, output } = memoryLogger();
    const gateway = new JuntosSeFazGateway({
      baseUrl: 'https://x',
      token: 'tok-secreto-123',
      logger,
    });
    const err = gateway.toGatewayError(
      axiosError({ status: 500, authorization: 'Bearer tok-secreto-123', data: { amount: 7.9 } }),
    );
    runErrorHandler(err, logger);
    expect(output()).not.toContain('tok-secreto-123');
  });

  test('Pagsmile: Basic auth e CPF do corpo não aparecem no log', () => {
    const { logger, output } = memoryLogger();
    const gateway = new PagsmileGateway({ appId: 'app', securityKey: 'chave-secreta', logger });
    const err = gateway.toGatewayError(
      axiosError({
        status: 500,
        authorization: 'Basic YXBwOmNoYXZlLXNlY3JldGE=',
        data: { customer: { identify: { number: '11032341882' } } },
      }),
    );
    runErrorHandler(err, logger);
    expect(output()).not.toContain('YXBwOmNoYXZlLXNlY3JldGE=');
    expect(output()).not.toContain('11032341882');
  });

  test('o log ainda diz o que aconteceu (código e status HTTP do gateway)', () => {
    const { logger, output } = memoryLogger();
    const gateway = new JuntosSeFazGateway({ baseUrl: 'https://x', token: 't', logger });
    const err = gateway.toGatewayError(axiosError({ status: 500, authorization: 'Bearer t' }));
    expect(err.httpStatus).toBe(500);
    expect(err.causeCode).toBe('ERR_BAD_RESPONSE');
    runErrorHandler(err, logger);
    expect(output()).toContain('gateway_error');
  });
});
