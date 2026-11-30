// Formulário do checkout. Campos desconhecidos (ex.: "amount") são descartados pelo zod:
// o preço nunca vem do navegador (PAG-02).
const { z } = require('zod');
const { email } = require('./auth');
const { normalizeCpf, isValidCpf } = require('../domain/cpf');

const GATEWAYS = ['juntossefaz', 'pagsmile'];

const checkoutSchema = z
  .object({
    name: z
      .string({ error: 'Informe o nome.' })
      .trim()
      .min(2, { error: 'Informe o nome.' })
      .max(120, { error: 'Nome longo demais.' }),
    email,
    gateway: z.enum(GATEWAYS, { error: 'Escolha uma forma de pagamento.' }),
    cpf: z
      .string()
      .max(20, { error: 'CPF inválido.' })
      .optional()
      .transform((value) => (value ? normalizeCpf(value) : undefined)),
  })
  .superRefine((data, ctx) => {
    if (data.gateway === 'pagsmile' && !data.cpf) {
      ctx.addIssue({
        code: 'custom',
        path: ['cpf'],
        message: 'Informe o CPF para pagar com a Pagsmile.',
      });
    } else if (data.cpf && !isValidCpf(data.cpf)) {
      ctx.addIssue({ code: 'custom', path: ['cpf'], message: 'CPF inválido.' });
    }
  });

// "Gerar novo Pix": só a forma de pagamento e o CPF (se for Pagsmile).
const retrySchema = z
  .object({
    gateway: z.enum(GATEWAYS, { error: 'Escolha uma forma de pagamento.' }),
    cpf: z
      .string()
      .max(20, { error: 'CPF inválido.' })
      .optional()
      .transform((value) => (value ? normalizeCpf(value) : undefined)),
  })
  .superRefine((data, ctx) => {
    if (data.gateway === 'pagsmile' && !data.cpf) {
      ctx.addIssue({
        code: 'custom',
        path: ['cpf'],
        message: 'Informe o CPF para pagar com a Pagsmile.',
      });
    } else if (data.cpf && !isValidCpf(data.cpf)) {
      ctx.addIssue({ code: 'custom', path: ['cpf'], message: 'CPF inválido.' });
    }
  });

module.exports = { checkoutSchema, retrySchema, GATEWAYS };
