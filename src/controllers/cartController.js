// Mesma rota responde HTML (formulário sem JavaScript) ou JSON (fetch), conforme o Accept (ARQ-22).
const { z } = require('zod');
const { NotFoundError, ConflictError } = require('../errors');

const productId = z.uuid();

function readProductId(req) {
  const parsed = productId.safeParse(req.params.productId);
  if (!parsed.success) throw new NotFoundError('E-book não encontrado.');
  return parsed.data;
}

function cartController({ cart }) {
  const who = (req) => ({ userId: req.session.user?.id, guestItems: req.session.guestCart ?? [] });

  function reply(req, res, result, message) {
    if (result.guestItems) req.session.guestCart = result.guestItems;
    // HTML primeiro: sem cabeçalho Accept, o res.format escolhe a primeira opção.
    res.format({
      html: () => {
        req.session.flash = { type: 'success', message };
        res.redirect('/carrinho');
      },
      json: () => res.json({ count: result.count }),
    });
  }

  return {
    async show(req, res) {
      const view = await cart.view(who(req));
      res.set('Cache-Control', 'no-store');
      res.format({
        html: () => res.render('pages/carrinho', { title: 'Carrinho', ...view }),
        json: () =>
          res.json({
            items: view.items.map(({ id, title, priceCents }) => ({ id, title, priceCents })),
            unavailable: view.unavailable,
            count: view.count,
            totalCents: view.totalCents,
          }),
      });
    },

    async add(req, res) {
      const id = readProductId(req);
      try {
        reply(req, res, await cart.add({ ...who(req), productId: id }), 'Adicionado ao carrinho.');
      } catch (err) {
        // Sem JavaScript, "já comprado" vira aviso no carrinho em vez de página de erro.
        if (err instanceof ConflictError && req.accepts(['json', 'html']) === 'html') {
          req.session.flash = { type: 'error', message: err.message };
          return res.redirect('/carrinho');
        }
        throw err;
      }
    },

    async remove(req, res) {
      const id = readProductId(req);
      reply(req, res, await cart.remove({ ...who(req), productId: id }), 'Removido do carrinho.');
    },
  };
}

module.exports = { cartController };
