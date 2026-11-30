// Regras do pagamento depois do checkout. O banco é a fonte da verdade do status (ADR-004):
// o navegador só lê; o status muda só por gateway, simulação ou vencimento, sempre em applyResult.
const { assertPaymentTransition } = require('../domain/paymentStatus');
const { NotFoundError } = require('../errors');

class PaymentService {
  constructor({ transaction, payments, orders, affiliates, gateways, logger, clock }) {
    Object.assign(this, { transaction, payments, orders, affiliates, gateways, logger });
    this.clock = clock ?? { now: () => new Date() };
  }

  /** Pagamento do próprio cliente; de outro cliente é 404, para nem confirmar que existe (PAG-19). */
  async getForOwner(userId, paymentId) {
    const payment = await this.payments.findForOwner(paymentId, userId);
    if (!payment) throw new NotFoundError('Pagamento não encontrado.');
    return payment;
  }

  /** Usado pela página e pelo polling: lê o banco e marca o Pix vencido como expired (PAG-24). */
  async refreshStatus(userId, paymentId) {
    const payment = await this.getForOwner(userId, paymentId);
    if (
      payment.status === 'pending' &&
      payment.expiresAt &&
      payment.expiresAt <= this.clock.now()
    ) {
      await this.applyResult(payment.id, {
        status: 'expired',
        source: 'polling',
        eventKey: `expire:${payment.id}`,
      });
      return this.getForOwner(userId, paymentId);
    }
    return payment;
  }

  /**
   * ÚNICO lugar que muda o status de um pagamento, numa transação curta com o pagamento travado.
   * Devolve { changed, reason } e nunca muda nada fora das transições permitidas.
   */
  async applyResult(paymentId, { status, amountCents, source, gatewayStatus, eventKey }) {
    return this.transaction(async (db) => {
      const current = await this.payments.lockById(db, paymentId);
      if (!current) throw new NotFoundError('Pagamento não encontrado.');
      // Já saiu de pending (ex.: segunda aprovação): nada a fazer, sem erro (idempotente).
      if (current.status !== 'pending') return { changed: false, reason: 'not_pending' };
      assertPaymentTransition(current.status, status); // 409 se a seta não existir (PAG-05)

      const isNew = await this.payments.insertEvent(db, {
        paymentId,
        eventKey,
        source,
        gatewayStatus,
        fromStatus: current.status,
        toStatus: status,
        amountCents,
      });
      if (!isNew) return { changed: false, reason: 'duplicate_event' };

      await this.payments.setStatus(db, paymentId, current.status, status);
      this.logger.info(
        { paymentId, from: current.status, to: status, source },
        'status do pagamento',
      );
      return { changed: true };
    });
  }
}

module.exports = PaymentService;
