const HealthService = require('../../../src/services/HealthService');

const gateways = {
  available: () => [
    { id: 'juntossefaz', label: 'Pix via Juntos Se Faz', enabled: true },
    { id: 'pagsmile', label: 'Pix via Pagsmile', enabled: false },
  ],
};

describe('HealthService', () => {
  test('banco respondendo: status ok e situação de cada gateway', async () => {
    const service = new HealthService({ health: { ping: async () => true }, gateways });
    await expect(service.check()).resolves.toEqual({
      status: 'ok',
      app: 'ok',
      db: 'ok',
      gateways: { juntossefaz: 'configured', pagsmile: 'not_configured' },
    });
  });

  test('banco fora do ar: status degraded, sem lançar erro', async () => {
    const service = new HealthService({
      health: {
        ping: async () => {
          throw new Error('ECONNREFUSED');
        },
      },
      gateways,
    });
    const result = await service.check();
    expect(result.status).toBe('degraded');
    expect(result.db).toBe('error');
  });

  test('funciona sem registro de gateways (antes do REQ-08)', async () => {
    const service = new HealthService({ health: { ping: async () => true } });
    await expect(service.check()).resolves.toMatchObject({ status: 'ok', gateways: {} });
  });
});
