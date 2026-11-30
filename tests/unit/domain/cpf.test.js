const { normalizeCpf, isValidCpf } = require('../../../src/domain/cpf');

describe('CPF (PAG-21)', () => {
  test('remove pontos, traço e espaços', () => {
    expect(normalizeCpf(' 110.323.418-82 ')).toBe('11032341882');
  });

  test('valor ausente vira texto vazio', () => {
    expect(normalizeCpf(undefined)).toBe('');
  });

  // 123.456.789-09: a conta do primeiro dígito dá resto 10, que vira 0.
  test.each(['11032341882', '110.323.418-82', '52998224725', '529.982.247-25', '12345678909'])(
    '%s é válido (dígitos verificadores conferem)',
    (cpf) => {
      expect(isValidCpf(cpf)).toBe(true);
    },
  );

  test.each([
    ['11032341883', 'segundo dígito errado'],
    ['11032341872', 'primeiro dígito errado'],
    ['11111111111', 'sequência repetida'],
    ['00000000000', 'sequência repetida'],
    ['1103234188', 'só 10 dígitos'],
    ['110323418821', '12 dígitos'],
    ['abc.def.ghi-jk', 'letras'],
    ['', 'vazio'],
  ])('%s é inválido (%s)', (cpf) => {
    expect(isValidCpf(cpf)).toBe(false);
  });

  test('valores que não são texto são inválidos', () => {
    expect(isValidCpf(undefined)).toBe(false);
    expect(isValidCpf(11032341882)).toBe(false);
  });
});
