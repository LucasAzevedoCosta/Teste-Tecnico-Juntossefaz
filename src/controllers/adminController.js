const { z } = require('zod');
const { NotFoundError } = require('../errors');

const orderId = z.uuid();

function adminController({ admin }) {
  return {
    async orders(req, res) {
      const orders = await admin.listOrders();
      res.set('Cache-Control', 'no-store');
      res.render('pages/admin-pedidos', {
        title: 'Pedidos (interno)',
        orders,
        canRefund: req.employee.can('orders:refund'),
        canSeeCustomers: req.employee.can('customers:read'),
      });
    },

    async refund(req, res) {
      const parsed = orderId.safeParse(req.params.id);
      if (!parsed.success) throw new NotFoundError('Pedido não encontrado.');
      const result = await admin.refund(parsed.data, req.employee);
      res.set('Cache-Control', 'no-store');
      res.format({
        html: () => {
          req.session.flash = { type: 'success', message: 'Pedido reembolsado.' };
          res.redirect('/admin/pedidos');
        },
        json: () => res.json(result),
      });
    },
  };
}

module.exports = { adminController };
