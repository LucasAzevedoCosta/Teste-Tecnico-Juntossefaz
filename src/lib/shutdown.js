// Encerramento gracioso (ARQ-18): ao receber SIGTERM (docker stop, novo deploy no Render),
// para de aceitar conexões, espera as requisições em andamento, fecha o pool do Postgres e sai.
// Se algo travar, um timeout de segurança força a saída.
function gracefulShutdown({
  server,
  container,
  logger,
  signal,
  exit = process.exit,
  timeoutMs = 10_000,
}) {
  logger.info(`${signal} recebido, encerrando...`);
  const timer = setTimeout(() => {
    logger.error('encerramento demorou demais; saindo à força');
    exit(1);
  }, timeoutMs);
  timer.unref?.();

  return new Promise((resolve) => {
    server.close(async (err) => {
      let code = err ? 1 : 0;
      if (err) logger.error({ err }, 'erro ao fechar o servidor HTTP');
      try {
        await container.close();
      } catch (closeErr) {
        logger.error({ err: closeErr }, 'erro ao fechar o banco');
        code = 1;
      }
      clearTimeout(timer);
      exit(code);
      resolve();
    });
  });
}

module.exports = { gracefulShutdown };
