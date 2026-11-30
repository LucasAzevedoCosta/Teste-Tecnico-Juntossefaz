// Painel do afiliado e ativação do perfil.
function affiliateController({ affiliates, config }) {
  return {
    async panel(req, res) {
      const data = await affiliates.panel(req.session.user.id);
      res.set('Cache-Control', 'no-store');
      res.render('pages/afiliados', {
        title: 'Programa de afiliados',
        data,
        referralBase: config.appBaseUrl,
      });
    },

    async activate(req, res) {
      await affiliates.activate(req.session.user);
      req.session.flash = { type: 'success', message: 'Pronto! Seu link de afiliado está ativo.' };
      res.redirect('/afiliados/painel');
    },
  };
}

module.exports = { affiliateController };
