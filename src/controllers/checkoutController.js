// Checkout: só valida a entrada e chama o CheckoutService (ARQ-01). A regra toda está no service.
const { checkoutSchema } = require('../validators/checkout');
const { parseOrThrow } = require('../validators');
const { AppError } = require('../errors');

function checkoutController({ checkout, cart, gateways }) {
  async function renderForm(
    req,
    res,
    { status = 200, error = null, fields = {}, values = {} } = {},
  ) {
    const summary = await cart.view({ userId: req.session.user.id });
    res.set('Cache-Control', 'no-store');
    res.status(status).render('pages/checkout', {
      title: 'Pagamento',
      ...summary,
      options: gateways.available(),
      error,
      fields,
      values,
    });
  }

  return {
    async show(req, res) {
      const summary = await cart.view({ userId: req.session.user.id });
      if (summary.count === 0) {
        req.session.flash = { type: 'error', message: 'Seu carrinho está vazio.' };
        return res.redirect('/carrinho');
      }
      const { name, email } = req.session.user;
      await renderForm(req, res, { values: { name, email } });
    },

    async create(req, res) {
      const wantsJson = req.accepts(['html', 'json']) === 'json';
      // Nunca devolvemos o CPF para a página: ele não é guardado em lugar nenhum.
      const values = { name: req.body.name, email: req.body.email, gateway: req.body.gateway };
      let result;
      try {
        const data = parseOrThrow(checkoutSchema, req.body);
        result = await checkout.checkout({
          userId: req.session.user.id,
          gateway: data.gateway,
          customer: { name: data.name, email: data.email, cpf: data.cpf },
          affiliateCode: req.affiliateRef, // cookie do link de afiliado (middleware affiliateRef)
        });
      } catch (err) {
        if (wantsJson || !(err instanceof AppError) || (err.status >= 500 && err.status !== 503)) {
          throw err;
        }
        if (err.code === 'validation_error' && err.message === 'Seu carrinho está vazio.') {
          req.session.flash = { type: 'error', message: err.message };
          return res.redirect('/carrinho');
        }
        return renderForm(req, res, {
          status: err.status,
          error: err.message,
          fields: err.fields ?? {},
          values,
        });
      }

      const url = `/pagamento/${result.paymentId}`;
      if (result.error) req.session.flash = { type: 'error', message: result.error };
      if (wantsJson)
        return res.status(201).json({ paymentId: result.paymentId, url, error: result.error });
      res.redirect(url);
    },
  };
}

module.exports = { checkoutController };
