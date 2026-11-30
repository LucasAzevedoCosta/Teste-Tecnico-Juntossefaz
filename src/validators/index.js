// Valida com zod e, se falhar, lança ValidationError com uma mensagem por campo.
const { ValidationError } = require('../errors');

function parseOrThrow(schema, data, message = 'Confira os campos destacados.') {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'form';
    if (!fields[field]) fields[field] = issue.message; // a primeira mensagem de cada campo
  }
  throw new ValidationError(message, fields);
}

module.exports = { parseOrThrow };
