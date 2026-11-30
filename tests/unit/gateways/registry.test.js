const { createGatewayRegistry, buildGatewayRegistry } = require('../../../src/gateways/registry');
const { AppError, GatewayError } = require('../../../src/errors');
const { loadEnv } = require('../../../src/config/env');

const fakeGateway = (name, label, configured) => ({
  name,
  label,
  isConfigured: () => configured,
});

const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

describe('registro de gateways (REQ-08)', () => {
  const registry = createGatewayRegistry([
    fakeGateway('juntossefaz', 'Pix via Juntos Se Faz', true),
    fakeGateway('pagsmile', 'Pix via Pagsmile', false),
  ]);

  test('get devolve o gateway configurado', () => {
    expect(registry.get('juntossefaz').name).toBe('juntossefaz');
  });

  test('gateway inexistente: 400 "Gateway inválido"', () => {
    for (const name of ['paypal', '__proto__', 'constructor', '', undefined]) {
      expect(() => registry.get(name)).toThrow(AppError);
      try {
        registry.get(name);
      } catch (err) {
        expect(err.status).toBe(400);
        expect(err.code).toBe('invalid_gateway');
      }
    }
  });

  test('gateway sem credencial: 503 "indisponível no momento" (PAG-25)', () => {
    expect(() => registry.get('pagsmile')).toThrow(GatewayError);
    try {
      registry.get('pagsmile');
    } catch (err) {
      expect(err.status).toBe(503);
      expect(err.message).toBe('Pix via Pagsmile indisponível no momento.');
    }
  });

  test('available lista os dois com enabled true/false, para o checkout', () => {
    expect(registry.available()).toEqual([
      { id: 'juntossefaz', label: 'Pix via Juntos Se Faz', enabled: true },
      { id: 'pagsmile', label: 'Pix via Pagsmile', enabled: false },
    ]);
  });
});

describe('buildGatewayRegistry a partir da configuração', () => {
  const base = { DATABASE_URL: 'postgres://x@db/x', SESSION_SECRET: 'a'.repeat(32) };

  test('sem credenciais da Pagsmile, o Juntos Se Faz continua funcionando (PAG-25)', () => {
    const registry = buildGatewayRegistry(loadEnv({ ...base, JSF_API_TOKEN: 'tok' }), { logger });
    expect(registry.available()).toEqual([
      { id: 'juntossefaz', label: 'Pix via Juntos Se Faz', enabled: true },
      { id: 'pagsmile', label: 'Pix via Pagsmile', enabled: false },
    ]);
    expect(registry.get('juntossefaz').isConfigured()).toBe(true);
    expect(() => registry.get('pagsmile')).toThrow(GatewayError);
  });

  test('sem nenhuma credencial o app não quebra: os dois ficam desabilitados', () => {
    const registry = buildGatewayRegistry(loadEnv(base), { logger });
    expect(registry.available().map((g) => g.enabled)).toEqual([false, false]);
  });

  test('com as duas credenciais, os dois ficam habilitados', () => {
    const registry = buildGatewayRegistry(
      loadEnv({
        ...base,
        JSF_API_TOKEN: 'tok',
        PAGSMILE_APP_ID: 'app',
        PAGSMILE_SECURITY_KEY: 'key',
      }),
      { logger },
    );
    expect(registry.available().every((g) => g.enabled)).toBe(true);
  });
});
