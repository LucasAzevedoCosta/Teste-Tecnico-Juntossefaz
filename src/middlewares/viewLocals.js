// Variáveis que toda view usa: usuário logado, token CSRF, contador do carrinho e avisos.
const { csrfToken } = require('./csrf');

function viewLocals({ config, cart }) {
  return async (req, res, next) => {
    res.locals.currentUser = req.session.user ?? null;
    res.locals.csrfToken = csrfToken(req);
    res.locals.paymentSimulationEnabled = config.paymentSimulationEnabled;
    // Aviso de uma vez só (ex.: "Adicionado ao carrinho"), lido e apagado da sessão.
    res.locals.flash = req.session.flash ?? null;
    delete req.session.flash;
    res.locals.cartCount = 0;
    if (cart && req.method === 'GET' && req.accepts(['html', 'json']) === 'html') {
      res.locals.cartCount = await cart.count({
        userId: req.session.user?.id,
        guestItems: req.session.guestCart,
      });
    }
    next();
  };
}

module.exports = { viewLocals };
