// Encerramento gracioso (ARQ-18): docker stop e deploy no Render mandam SIGTERM.
const { gracefulShutdown } = require('../../src/lib/shutdown');

function fakes({ closeError } = {}) {
  const order = [];
  const server = {
    close: jest.fn((cb) => {
      order.push('server.close');
      setImmediate(() => cb(closeError));
    }),
  };
  const container = {
    close: jest.fn(async () => {
      order.push('container.close');
    }),
  };
  const logger = { info: jest.fn(), error: jest.fn() };
  const exit = jest.fn((code) => order.push(`exit ${code}`));
  return { server, container, logger, exit, order };
}

describe('gracefulShutdown (ARQ-18)', () => {
  test('para de aceitar conexões, espera as requisições, fecha o banco e sai com 0', async () => {
    const f = fakes();
    await gracefulShutdown({ ...f, signal: 'SIGTERM', timeoutMs: 1000 });
    expect(f.order).toEqual(['server.close', 'container.close', 'exit 0']);
  });

  test('erro ao fechar sai com 1, mas ainda fecha o banco', async () => {
    const f = fakes({ closeError: new Error('falhou') });
    await gracefulShutdown({ ...f, signal: 'SIGTERM', timeoutMs: 1000 });
    expect(f.container.close).toHaveBeenCalled();
    expect(f.exit).toHaveBeenLastCalledWith(1);
  });

  test('se travar, o timeout de segurança força a saída com 1', async () => {
    jest.useFakeTimers();
    const f = fakes();
    f.server.close = jest.fn(); // nunca chama o callback
    const promise = gracefulShutdown({ ...f, signal: 'SIGTERM', timeoutMs: 10_000 });
    jest.advanceTimersByTime(10_000);
    expect(f.exit).toHaveBeenCalledWith(1);
    jest.useRealTimers();
    void promise;
  });
});
