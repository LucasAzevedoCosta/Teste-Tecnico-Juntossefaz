// Painel interno. Quem pode o quê é decidido por permissão (requirePermission), nunca pelo nome
// do papel (ADR-012). Aqui ficam as regras do reembolso.
const { assertPaymentTransition, assertOrderTransition } = require('../domain/paymentStatus');
const { NotFoundError, ConflictError } = require('../errors');

class AdminService {
  constructor({ transaction, employees, orders, payments, affiliates, logger }) {
    Object.assign(this, { transaction, employees, orders, payments, affiliates, logger });
  }

  /** Funcionário com permissões atuais do banco, ou null se a pessoa não é funcionária. */
  employee(userId) {
    return this.employees.findWithPermissions(userId);
  }

  listOrders() {
    return this.orders.listRecent(50);
  }

  /**
   * Reembolso registrado no sistema: pagamento approved -> refunded, pedido paid -> refunded e
   * comissão cancelada (PAG-39), numa transação. O estorno no gateway não é chamado: os dois
   * sandboxes não movimentam dinheiro (decisão documentada no README).
   */
  async refund(orderId, employee) {
    return this.transaction(async (db) => {
      const order = await this.orders.lockById(db, orderId);
      if (!order) throw new NotFoundError('Pedido não encontrado.');
      if (order.status !== 'paid') {
        throw new ConflictError('Só pedidos pagos podem ser reembolsados.', 'not_refundable');
      }
      const payment = await this.orders.lockApprovedPayment(db, orderId);
      if (!payment) throw new ConflictError('Pedido sem pagamento aprovado.', 'not_refundable');

      assertPaymentTransition('approved', 'refunded');
      assertOrderTransition('paid', 'refunded');
      await this.payments.insertEvent(db, {
        paymentId: payment.id,
        eventKey: `refund:${payment.id}`,
        source: 'api',
        fromStatus: 'approved',
        toStatus: 'refunded',
      });
      await this.payments.setStatus(db, payment.id, 'approved', 'refunded');
      await this.orders.setStatus(db, orderId, 'paid', 'refunded');

      const commission = await this.affiliates.cancelCommission(db, orderId);
      if (commission === 'already_paid') {
        this.logger.warn({ orderId }, 'reembolso de pedido com comissão já paga: ajuste manual');
      }
      this.logger.info({ orderId, by: employee.id }, 'pedido reembolsado');
      return { orderId, status: 'refunded', commission };
    });
  }
}

module.exports = AdminService;
