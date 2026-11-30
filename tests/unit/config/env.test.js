const { loadEnv, ConfigError } = require('../../../src/config/env');

// Ambiente mínimo válido: só o que é obrigatório.
const base = {
  DATABASE_URL: 'postgres://app:app@db:5432/estante',
  SESSION_SECRET: 'a'.repeat(32),
};

describe('loadEnv: configuração validada na inicialização', () => {
  test('aceita o ambiente mínimo e preenche os valores padrão', () => {
    const config = loadEnv(base);

    expect(config.port).toBe(3000);
    expect(config.nodeEnv).toBe('development');
    expect(config.isProduction).toBe(false);
    expect(config.storageDir).toBe('storage/private');
    expect(config.appBaseUrl).toBe('http://localhost:3000');
    expect(config.affiliateCookieDays).toBe(30);
    expect(config.paymentSimulationEnabled).toBe(false);
    expect(config.jsf.baseUrl).toBe('https://www.juntosefaz.com.br/gateway/api/v1');
    expect(config.pagsmile.baseUrl).toBe('https://gateway-test.pagsmile.com');
  });

  test('não sobe sem DATABASE_URL e diz o que falta (ARQ-08)', () => {
    const { DATABASE_URL: _omitido, ...semBanco } = base;
    expect(() => loadEnv(semBanco)).toThrow(ConfigError);
    expect(() => loadEnv(semBanco)).toThrow(/DATABASE_URL/);
  });

  test('não sobe com SESSION_SECRET menor que 32 caracteres (ARQ-08)', () => {
    expect(() => loadEnv({ ...base, SESSION_SECRET: 'curto' })).toThrow(/SESSION_SECRET.*32/);
  });

  test('a mensagem de erro não mostra o valor do segredo (PAG-18)', () => {
    try {
      loadEnv({ ...base, SESSION_SECRET: 'segredo-que-nao-pode-vazar' });
      throw new Error('deveria ter lançado ConfigError');
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      expect(err.message).not.toContain('segredo-que-nao-pode-vazar');
    }
  });

  test('DATABASE_URL precisa ser uma URL do Postgres', () => {
    expect(() => loadEnv({ ...base, DATABASE_URL: 'mysql://x' })).toThrow(/DATABASE_URL/);
  });

  describe('PAYMENT_SIMULATION_ENABLED (PAG-29, ADR-021)', () => {
    test("o texto 'false' vira false (não usamos z.coerce.boolean)", () => {
      expect(
        loadEnv({ ...base, PAYMENT_SIMULATION_ENABLED: 'false' }).paymentSimulationEnabled,
      ).toBe(false);
    });

    test("o texto 'true' vira true, mesmo em produção", () => {
      const config = loadEnv({
        ...base,
        NODE_ENV: 'production',
        PAYMENT_SIMULATION_ENABLED: 'true',
      });
      expect(config.isProduction).toBe(true);
      expect(config.paymentSimulationEnabled).toBe(true);
    });

    test('valor diferente de true ou false é recusado', () => {
      expect(() => loadEnv({ ...base, PAYMENT_SIMULATION_ENABLED: 'sim' })).toThrow(
        /PAYMENT_SIMULATION_ENABLED/,
      );
    });
  });

  describe('gateways (PAG-25)', () => {
    test('credenciais vazias no .env viram "não configurado", sem derrubar o app', () => {
      const config = loadEnv({
        ...base,
        JSF_API_TOKEN: '',
        PAGSMILE_APP_ID: '',
        PAGSMILE_SECURITY_KEY: '',
      });
      expect(config.jsf.token).toBeUndefined();
      expect(config.pagsmile.appId).toBeUndefined();
      expect(config.pagsmile.securityKey).toBeUndefined();
    });

    test('notify_url da Pagsmile é montada a partir de APP_BASE_URL', () => {
      const config = loadEnv({ ...base, APP_BASE_URL: 'https://estante-pix.onrender.com' });
      expect(config.pagsmile.notifyUrl).toBe(
        'https://estante-pix.onrender.com/api/webhooks/pagsmile',
      );
    });
  });
});
