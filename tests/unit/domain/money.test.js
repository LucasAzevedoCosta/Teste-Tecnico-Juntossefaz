const {
  sumCents,
  toReaisNumber,
  toReaisString,
  toCents,
  formatBRL,
} = require('../../../src/domain/money');

describe('money: dinheiro sempre em centavos inteiros', () => {
  test('soma 10 + 20 + 350 centavos = 380, sem erro de ponto flutuante (PAG-01)', () => {
    expect(sumCents([10, 20, 350])).toBe(380);
    // Em reais daria 0.1 + 0.2 + 3.5 = 3.8000000000000003
    expect(sumCents([])).toBe(0);
  });

  test('sumCents recusa valores que não são centavos inteiros', () => {
    expect(() => sumCents([10, 0.5])).toThrow(TypeError);
  });

  describe('para o gateway (PAG-23)', () => {
    test('Juntos Se Faz recebe reais como número: 3990 -> 39.9', () => {
      expect(toReaisNumber(3990)).toBe(39.9);
      expect(toReaisNumber(350)).toBe(3.5);
      expect(toReaisNumber(1)).toBe(0.01);
    });

    test("Pagsmile recebe reais como texto com 2 casas: 3990 -> '39.90'", () => {
      expect(toReaisString(3990)).toBe('39.90');
      expect(toReaisString(100)).toBe('1.00');
      expect(toReaisString(5)).toBe('0.05');
      expect(toReaisString(123456)).toBe('1234.56');
    });

    test('conversões recusam centavos inválidos', () => {
      expect(() => toReaisNumber(39.9)).toThrow(TypeError);
      expect(() => toReaisString(-1)).toThrow(TypeError);
      expect(() => toReaisString('3990')).toThrow(TypeError);
    });
  });

  describe('vindo do gateway (PAG-32)', () => {
    test('"1.00", 1 e 1.0 viram 100 centavos', () => {
      expect(toCents('1.00')).toBe(100);
      expect(toCents(1)).toBe(100);
      expect(toCents(1.0)).toBe(100);
    });

    test('arredonda o erro de ponto flutuante: 39.9 -> 3990, 0.29 -> 29', () => {
      expect(toCents(39.9)).toBe(3990);
      expect(toCents('0.29')).toBe(29); // 0.29 * 100 = 28.999999999999996
    });

    test('recusa valores que não são dinheiro', () => {
      expect(() => toCents('abc')).toThrow(TypeError);
      expect(() => toCents('')).toThrow(TypeError);
      expect(() => toCents(null)).toThrow(TypeError);
      expect(() => toCents(-1)).toThrow(TypeError);
      expect(() => toCents(Infinity)).toThrow(TypeError);
    });
  });

  test('formatBRL mostra no padrão brasileiro', () => {
    expect(formatBRL(3990)).toBe('R$ 39,90');
    expect(formatBRL(350)).toBe('R$ 3,50');
    expect(formatBRL(5)).toBe('R$ 0,05');
    expect(formatBRL(123456789)).toBe('R$ 1.234.567,89');
  });
});
