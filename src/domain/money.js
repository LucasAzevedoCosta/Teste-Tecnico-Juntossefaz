// Dinheiro sempre em centavos inteiros (ADR-006). Reais só aparecem na borda:
// ao falar com um gateway (toReaisNumber / toReaisString) e ao mostrar na tela (formatBRL).

function assertCents(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`Valor em centavos inválido: ${value}`);
  }
}

/** Soma uma lista de valores em centavos. */
function sumCents(values) {
  return values.reduce((total, value) => {
    assertCents(value);
    return total + value;
  }, 0);
}

/** Juntos Se Faz: reais como número. 3990 -> 39.9 */
function toReaisNumber(cents) {
  assertCents(cents);
  return cents / 100;
}

/** Pagsmile: reais como texto com duas casas. 3990 -> '39.90' (sem ponto flutuante) */
function toReaisString(cents) {
  assertCents(cents);
  const reais = Math.floor(cents / 100);
  const centavos = String(cents % 100).padStart(2, '0');
  return `${reais}.${centavos}`;
}

/**
 * Valor vindo de um gateway ('1.00', 1, 39.9) para centavos inteiros (PAG-32).
 * Math.round corrige o erro do ponto flutuante: 0.29 * 100 = 28.999999999999996 -> 29.
 */
function toCents(value) {
  const isText = typeof value === 'string' && value.trim() !== '';
  if (typeof value !== 'number' && !isText) {
    throw new TypeError(`Valor monetário inválido: ${value}`);
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new TypeError(`Valor monetário inválido: ${value}`);
  }
  return Math.round(number * 100);
}

/** Para a tela: 123456789 -> 'R$ 1.234.567,89' */
function formatBRL(cents) {
  assertCents(cents);
  const reais = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const centavos = String(cents % 100).padStart(2, '0');
  return `R$ ${reais},${centavos}`;
}

module.exports = { assertCents, sumCents, toReaisNumber, toReaisString, toCents, formatBRL };
