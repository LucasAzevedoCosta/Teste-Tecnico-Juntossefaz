// Dois projetos: unitários (sem banco, sem rede) e integração (banco estante_test real).
// "make test ARGS=tests/unit" roda só os unitários; o globalSetup da integração só roda
// quando algum teste de integração é selecionado.
module.exports = {
  collectCoverageFrom: ['src/**/*.js'],
  coverageThreshold: {
    './src/domain/': { branches: 100, functions: 100, lines: 100, statements: 100 },
    './src/services/': { branches: 80, functions: 80, lines: 80, statements: 80 },
  },
  projects: [
    {
      displayName: 'unit',
      testMatch: ['<rootDir>/tests/unit/**/*.test.js'],
      testEnvironment: 'node',
    },
    {
      displayName: 'integration',
      testMatch: ['<rootDir>/tests/integration/**/*.test.js'],
      testEnvironment: 'node',
      globalSetup: '<rootDir>/tests/helpers/globalSetup.js',
      setupFiles: ['<rootDir>/tests/helpers/integrationEnv.js'],
    },
  ],
};
