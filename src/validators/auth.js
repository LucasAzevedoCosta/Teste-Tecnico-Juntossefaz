const { z } = require('zod');

const email = z
  .string({ error: 'Informe o e-mail.' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'E-mail inválido.' }).max(160, { error: 'E-mail longo demais.' }));

// bcrypt só considera os primeiros 72 bytes da senha; por isso o máximo.
const password = z
  .string({ error: 'Informe a senha.' })
  .min(8, { error: 'A senha precisa ter pelo menos 8 caracteres.' })
  .max(72, { error: 'A senha pode ter no máximo 72 caracteres.' });

const signUpSchema = z
  .object({
    name: z
      .string({ error: 'Informe seu nome.' })
      .trim()
      .min(2, { error: 'Informe seu nome.' })
      .max(120, { error: 'Nome longo demais.' }),
    email,
    password,
    passwordConfirmation: z.string({ error: 'Repita a senha.' }),
  })
  .refine((data) => data.password === data.passwordConfirmation, {
    error: 'As senhas não conferem.',
    path: ['passwordConfirmation'],
  });

// No login a senha não é validada pelo tamanho: qualquer erro vira a mesma mensagem (PAG-44).
const logInSchema = z.object({
  email,
  password: z.string({ error: 'Informe a senha.' }).min(1, { error: 'Informe a senha.' }).max(200),
});

/** Só caminhos internos ("/carrinho"); "//site.com" e URLs completas viram "/". */
function safeNext(next) {
  if (typeof next !== 'string') return '/';
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}

module.exports = { signUpSchema, logInSchema, safeNext, email };
