// Variáveis que toda view usa: usuário logado, token CSRF, contador do carrinho e avisos.
// O token CSRF (que cria a sessão) só é gerado para páginas HTML: health check, API e bots sem
// cookie não enchem a tabela session (achado M2 da revisão de segurança).
const { csrfToken } = require('./csrf');

function viewLocals({ config, cart }) {
  return async (req, res, next) => {
    // Resposta em HTML (inclui a página de erro de um POST de formulário)...
    const wantsHtml =
      !req.originalUrl.startsWith('/api') && req.accepts(['html', 'json']) === 'html';
    // ...e página aberta pelo navegador (GET): só ela cria o token/sessão e consome o aviso.
    const rendersPage = req.method === 'GET' && wantsHtml;

    res.locals.currentUser = req.session.user ?? null;
    res.locals.csrfToken = rendersPage ? csrfToken(req) : (req.session.csrfToken ?? '');
    res.locals.paymentSimulationEnabled = config.paymentSimulationEnabled;
    // Aviso de uma vez só (ex.: "Adicionado ao carrinho"), lido e apagado da sessão quando uma
    // página é mostrada (o polling da API não pode consumir o aviso antes do cliente vê-lo).
    res.locals.flash = null;
    if (rendersPage && req.session.flash) {
      res.locals.flash = req.session.flash;
      delete req.session.flash;
    }
    res.locals.cartCount = 0;
    if (cart && wantsHtml) {
      res.locals.cartCount = await cart.count({
        userId: req.session.user?.id,
        guestItems: req.session.guestCart,
      });
    }
    next();
  };
}

module.exports = { viewLocals };
