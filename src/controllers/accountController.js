// Meus pedidos, Meus livros e download. Tudo com no-store: são dados da conta (ARQ-15).
const { z } = require('zod');
const { NotFoundError } = require('../errors');

const productId = z.uuid();

function accountController({ account }) {
  return {
    async orders(req, res) {
      const orders = await account.listOrders(req.session.user.id);
      res.set('Cache-Control', 'no-store');
      res.render('pages/meus-pedidos', { title: 'Meus pedidos', orders });
    },

    async books(req, res) {
      const books = await account.listBooks(req.session.user.id);
      res.set('Cache-Control', 'no-store');
      res.render('pages/meus-livros', { title: 'Meus livros', books });
    },

    async download(req, res) {
      const parsed = productId.safeParse(req.params.productId);
      if (!parsed.success) throw new NotFoundError('E-book não encontrado nos seus pedidos.');
      const file = await account.getDownload(req.session.user.id, parsed.data);
      res.set('Cache-Control', 'no-store');
      res.download(file.filePath, file.fileName);
    },
  };
}

module.exports = { accountController };
