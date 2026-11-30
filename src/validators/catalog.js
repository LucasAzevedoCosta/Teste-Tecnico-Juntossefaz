// Filtros do catálogo vêm da URL. Valor inválido cai no padrão (.catch) em vez de virar erro:
// numa página pública de listagem, "?pagina=abc" deve mostrar a primeira página.
const { z } = require('zod');

const FORMATS = ['ebook', 'livro', 'guia', 'apostila'];
const FORMAT_LABELS = { ebook: 'E-book', livro: 'Livro', guia: 'Guia', apostila: 'Apostila' };

const catalogQuery = z.object({
  q: z
    .string()
    .trim()
    .max(100)
    .transform((text) => text || undefined)
    .optional()
    .catch(undefined),
  formato: z.enum(FORMATS).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(10_000).catch(1),
});

const productParams = z.object({ id: z.uuid() });

module.exports = { catalogQuery, productParams, FORMATS, FORMAT_LABELS };
