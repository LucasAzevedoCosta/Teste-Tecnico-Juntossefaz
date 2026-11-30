const { Writable } = require('stream');
const { createLogger } = require('../../../src/lib/logger');

// Captura as linhas que o pino escreveria no terminal.
function captureLogger() {
  const lines = [];
  const destination = new Writable({
    write(chunk, _enc, cb) {
      lines.push(chunk.toString());
      cb();
    },
  });
  const logger = createLogger({ level: 'info', destination });
  return { logger, output: () => lines.join('') };
}

describe('logger: campos sensíveis mascarados (PAG-18)', () => {
  test('mascara Authorization e Cookie de requisições', () => {
    const { logger, output } = captureLogger();
    logger.info({
      req: { headers: { authorization: 'Bearer token-secreto', cookie: 'connect.sid=abc' } },
    });

    expect(output()).not.toContain('token-secreto');
    expect(output()).not.toContain('connect.sid=abc');
    expect(output()).toContain('[mascarado]');
  });

  test('mascara senha, CPF, security_key e tokens em qualquer objeto', () => {
    const { logger, output } = captureLogger();
    logger.info({
      user: { password: 'minha-senha' },
      body: { cpf: '11032341882', security_key: 'chave-pagsmile', token: 'tok-123' },
      customer: { identify: { type: 'CPF', number: '11032341882' } },
    });

    const text = output();
    expect(text).not.toContain('minha-senha');
    expect(text).not.toContain('11032341882');
    expect(text).not.toContain('chave-pagsmile');
    expect(text).not.toContain('tok-123');
  });

  test('mantém os campos que não são sensíveis', () => {
    const { logger, output } = captureLogger();
    logger.info({ orderId: 'pedido-1', amountCents: 3990 }, 'pedido criado');
    expect(output()).toContain('pedido-1');
    expect(output()).toContain('pedido criado');
  });
});
