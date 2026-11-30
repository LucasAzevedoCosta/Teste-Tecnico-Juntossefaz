// CPF: normaliza (só dígitos) e confere os dois dígitos verificadores (PAG-21).
// O CPF só é usado para pedir o Pix na Pagsmile; nunca é gravado no banco (ADR-018).

function normalizeCpf(value) {
  return String(value ?? '').replace(/\D/g, '');
}

function checkDigit(digits, length) {
  let sum = 0;
  for (let i = 0; i < length; i += 1) sum += Number(digits[i]) * (length + 1 - i);
  const rest = (sum * 10) % 11;
  return rest === 10 ? 0 : rest;
}

function isValidCpf(value) {
  if (typeof value !== 'string') return false;
  const digits = normalizeCpf(value);
  if (!/^\d{11}$/.test(digits)) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false; // 111.111.111-11 passa na conta, mas é inválido
  return (
    checkDigit(digits, 9) === Number(digits[9]) && checkDigit(digits, 10) === Number(digits[10])
  );
}

module.exports = { normalizeCpf, isValidCpf };
