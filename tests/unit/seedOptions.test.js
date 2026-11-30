// Usuários de teste do seed em produção (achado A2 da revisão de segurança).
const { seedOptionsFromEnv, TEST_PASSWORD } = require('../../scripts/seed');

describe('seedOptionsFromEnv', () => {
  test('fora de produção: cria usuários de teste com a senha documentada no README', () => {
    expect(seedOptionsFromEnv({ NODE_ENV: 'development' })).toMatchObject({
      testUsers: true,
      password: TEST_PASSWORD,
    });
  });

  test('fora de produção dá para desligar com SEED_TEST_USERS=false', () => {
    expect(seedOptionsFromEnv({ SEED_TEST_USERS: 'false' }).testUsers).toBe(false);
  });

  test('em produção, por padrão, NÃO cria usuários de teste (nem admin com senha pública)', () => {
    expect(seedOptionsFromEnv({ NODE_ENV: 'production' }).testUsers).toBe(false);
  });

  test('em produção com SEED_TEST_USERS=true exige SEED_USERS_PASSWORD forte', () => {
    expect(() => seedOptionsFromEnv({ NODE_ENV: 'production', SEED_TEST_USERS: 'true' })).toThrow(
      /SEED_USERS_PASSWORD/,
    );
    expect(() =>
      seedOptionsFromEnv({
        NODE_ENV: 'production',
        SEED_TEST_USERS: 'true',
        SEED_USERS_PASSWORD: 'curta',
      }),
    ).toThrow(/12/);
    expect(() =>
      seedOptionsFromEnv({
        NODE_ENV: 'production',
        SEED_TEST_USERS: 'true',
        SEED_USERS_PASSWORD: TEST_PASSWORD + '-publica',
      }),
    ).not.toThrow();
  });

  test('em produção a senha pública do README é recusada', () => {
    expect(() =>
      seedOptionsFromEnv({
        NODE_ENV: 'production',
        SEED_TEST_USERS: 'true',
        SEED_USERS_PASSWORD: TEST_PASSWORD,
      }),
    ).toThrow(/pública/);
  });

  test('valor diferente de true/false é recusado', () => {
    expect(() => seedOptionsFromEnv({ SEED_TEST_USERS: 'sim' })).toThrow(/SEED_TEST_USERS/);
  });
});
