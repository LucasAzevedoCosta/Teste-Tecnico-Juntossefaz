// Páginas HTML (EJS). Rotas em português na URL.
const express = require('express');
const { catalogController } = require('../controllers/catalogController');
const { authController } = require('../controllers/authController');
const { cartController } = require('../controllers/cartController');
const { checkoutController } = require('../controllers/checkoutController');
const { paymentController } = require('../controllers/paymentController');
const { accountController } = require('../controllers/accountController');
const { affiliateController } = require('../controllers/affiliateController');
const { requireLogin } = require('../middlewares/requireLogin');

function webRoutes({ services, gateways, config, limiters }) {
  const router = express.Router();
  const catalog = catalogController({ catalog: services.catalog });
  const auth = authController({ auth: services.auth, cart: services.cart });
  const cart = cartController({ cart: services.cart });
  const checkout = checkoutController({
    checkout: services.checkout,
    cart: services.cart,
    gateways,
  });

  router.get('/', catalog.index);
  router.get('/catalogo', catalog.index);
  router.get('/produto/:id', catalog.show);

  router.get('/entrar', auth.showLogIn);
  router.post('/entrar', limiters.login, auth.logIn);
  router.get('/cadastro', auth.showSignUp);
  router.post('/cadastro', limiters.signUp, auth.signUp);
  router.post('/sair', auth.logOut);

  router.get('/carrinho', cart.show);
  router.post('/carrinho/:productId', cart.add);
  router.post('/carrinho/:productId/remover', cart.remove);

  const payment = paymentController({ payments: services.payments, gateways, config });

  const account = accountController({ account: services.account });
  const affiliate = affiliateController({ affiliates: services.affiliates, config });

  router.get('/checkout', requireLogin, checkout.show);
  router.post('/checkout', requireLogin, limiters.checkout, checkout.create);

  router.get('/pagamento/:id', requireLogin, payment.page);
  router.post('/pagamento/:id/novo-pix', requireLogin, limiters.checkout, payment.retry);
  // A simulação decide pela variável, nunca pelo NODE_ENV (ADR-021). Desligada, a rota não existe.
  if (config.paymentSimulationEnabled) {
    router.post('/pagamento/:id/simular', requireLogin, payment.simulate);
  }

  router.get('/meus-pedidos', requireLogin, account.orders);
  router.get('/meus-livros', requireLogin, account.books);
  router.get('/meus-livros/:productId/download', requireLogin, account.download);

  router.get('/afiliados/painel', requireLogin, affiliate.panel);
  router.post('/afiliados/ativar', requireLogin, affiliate.activate);

  return router;
}

module.exports = { webRoutes };
