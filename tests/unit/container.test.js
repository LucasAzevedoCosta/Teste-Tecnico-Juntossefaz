const { Pool } = require('pg');
const { createContainer } = require('../../src/container');
const { loadEnv } = require('../../src/config/env');
const { createLogger } = require('../../src/lib/logger');

const config = loadEnv({
  DATABASE_URL: 'postgres://app:app@localhost:1/nao-conecta',
  SESSION_SECRET: 'a'.repeat(32),
});
const logger = createLogger({ level: 'silent' });

describe('container (composition root)', () => {
  test('cria um único Pool e o encerra no close() (ARQ-09)', async () => {
    const container = createContainer(config, { logger });
    expect(container.pool).toBeInstanceOf(Pool);
    await expect(container.close()).resolves.toBeUndefined();
    expect(container.pool.ended).toBe(true);
  });

  test('monta os services com as dependências injetadas (ARQ-02)', async () => {
    const container = createContainer(config, { logger });
    expect(container.services.health).toBeDefined();
    await container.close();
  });

  test('monta o registro com os dois gateways, mesmo sem credenciais (REQ-08)', async () => {
    const container = createContainer(config, { logger });
    expect(container.gateways.available().map((g) => g.id)).toEqual(['juntossefaz', 'pagsmile']);
    await container.close();
  });

  test('o health check mostra a situação dos gateways', async () => {
    const container = createContainer(config, { logger });
    container.repos.health.ping = async () => true; // sem banco neste teste unitário
    await expect(container.services.health.check()).resolves.toMatchObject({
      gateways: { juntossefaz: 'not_configured', pagsmile: 'not_configured' },
    });
    await container.close();
  });
});
