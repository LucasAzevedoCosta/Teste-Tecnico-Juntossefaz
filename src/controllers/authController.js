// Formulários de cadastro, login e saída. Erros de formulário voltam para a mesma página,
// com os campos preenchidos e a mensagem ao lado (melhor que uma página de erro genérica).
const { signUpSchema, logInSchema, safeNext } = require('../validators/auth');
const { parseOrThrow } = require('../validators');
const { AppError } = require('../errors');
const { regenerateSession, destroySession } = require('../lib/sessionHelpers');

function authController({ auth, cart }) {
  /** Entra na conta: sessão nova (PAG-43), carrinho de visitante levado junto. */
  async function startSession(req, user) {
    const guestItems = req.session.guestCart ?? [];
    await regenerateSession(req, {
      user: { id: user.id, name: user.name, email: user.email },
      flash: { type: 'success', message: `Olá, ${user.name.split(' ')[0]}!` },
    });
    if (cart && guestItems.length) await cart.mergeGuest(user.id, guestItems);
  }

  function renderForm(res, view, { status = 200, error = null, fields = {}, values = {} } = {}) {
    res.status(status).render(view, {
      title: view === 'pages/entrar' ? 'Entrar' : 'Criar conta',
      error,
      fields,
      values,
    });
  }

  return {
    showLogIn(req, res) {
      if (req.session.user) return res.redirect('/');
      renderForm(res, 'pages/entrar', { values: { next: safeNext(req.query.next) } });
    },

    async logIn(req, res) {
      const values = { email: req.body.email, next: safeNext(req.body.next) };
      try {
        const data = parseOrThrow(logInSchema, req.body);
        const user = await auth.authenticate(data);
        await startSession(req, user);
        res.redirect(values.next);
      } catch (err) {
        if (!(err instanceof AppError) || err.status >= 500) throw err;
        // Mensagem única no login, não importa o motivo (PAG-44).
        renderForm(res, 'pages/entrar', {
          status: err.status === 422 ? 401 : err.status,
          error: 'E-mail ou senha inválidos.',
          values,
        });
      }
    },

    showSignUp(req, res) {
      if (req.session.user) return res.redirect('/');
      renderForm(res, 'pages/cadastro', { values: { next: safeNext(req.query.next) } });
    },

    async signUp(req, res) {
      const values = { name: req.body.name, email: req.body.email, next: safeNext(req.body.next) };
      try {
        const data = parseOrThrow(signUpSchema, req.body);
        const user = await auth.register(data);
        await startSession(req, user);
        res.redirect(values.next);
      } catch (err) {
        if (!(err instanceof AppError) || err.status >= 500) throw err;
        renderForm(res, 'pages/cadastro', {
          status: err.status,
          error: err.message,
          fields: err.fields ?? {},
          values,
        });
      }
    },

    async logOut(req, res) {
      await destroySession(req); // a sessão some do Postgres: o cookie antigo não vale mais
      res.clearCookie('estante.sid');
      res.redirect('/');
    },
  };
}

module.exports = { authController };
