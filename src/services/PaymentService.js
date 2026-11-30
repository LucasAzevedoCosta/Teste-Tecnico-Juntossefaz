// Regras do pagamento depois do checkout. O banco é a fonte da verdade do status (ADR-004):
// o navegador só lê; o status muda só por gateway, simulação ou vencimento, sempre em applyResult.
const Affiliate = require('../domain/Affiliate');
const { assertPaymentTransition } = require('../domain/paymentStatus');
const { NotFoundError, ConflictError } = require('../errors');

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
   * Botão "Simular pagamento" (só Juntos Se Faz, só com PAYMENT_SIMULATION_ENABLED=true).
   * A chamada HTTP acontece FORA da transação; o resultado passa pelo mesmo applyResult.
   */
  async simulate(userId, paymentId, outcome) {
    const payment = await this.getForOwner(userId, paymentId);
    if (payment.gateway !== 'juntossefaz') {
      throw new ConflictError('Só pagamentos do Juntos Se Faz podem ser simulados.');
    }
    if (payment.status !== 'pending' || !payment.gatewayPaymentId) {
      throw new ConflictError('Este pagamento não está mais aguardando confirmação.');
    }
    const gateway = this.gateways.get('juntossefaz');
    const result = await gateway.simulate(payment.gatewayPaymentId, outcome);
    await this.applyResult(payment.id, {
      status: result.status,
      // O staging do Juntos Se Faz não devolve valor: o conferido é o que nós mesmos pedimos.
      amountCents: payment.amountCents,
      currency: payment.currency,
      source: 'simulation',
      gatewayStatus: result.gatewayStatus,
      eventKey: `juntossefaz:${payment.gatewayPaymentId}:${result.gatewayStatus}`,
    });
    return this.getForOwner(userId, paymentId);
  }

  /**
   * ÚNICO lugar que muda o status de um pagamento, numa transação curta com pagamento e pedido
   * travados (PAG-06). Aprovar exige: status pending, valor e moeda iguais aos do pedido (PAG-35).
   * Na mesma transação: evento idempotente, pagamento approved, pedido paid e comissão (PAG-38).
   * @returns {Promise<{ changed: boolean, reason?: string }>}
   */
  async applyResult(paymentId, { status, amountCents, currency, source, gatewayStatus, eventKey }) {
    return this.transaction(async (db) => {
      const current = await this.payments.lockById(db, paymentId);
      if (!current) throw new NotFoundError('Pagamento não encontrado.');
      // Já saiu de pending (ex.: segunda aprovação): nada a fazer, sem erro (idempotente).
      if (current.status !== 'pending') return { changed: false, reason: 'not_pending' };
      assertPaymentTransition(current.status, status); // 409 se a seta não existir (PAG-05)

      if (status === 'approved' && !this.amountMatches(current, { amountCents, currency })) {
        this.logger.error(
          { paymentId, expected: current.amountCents, received: amountCents, currency },
          'ALERTA: valor ou moeda do gateway diferente do pedido; pagamento NÃO aprovado',
        );
        return { changed: false, reason: 'amount_mismatch' };
      }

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
      if (status === 'approved') {
        await this.orders.markPaid(db, current.orderId);
        await this.createCommission(db, current);
      }
      this.logger.info(
        { paymentId, from: current.status, to: status, source },
        'status do pagamento',
      );
      return { changed: true };
    });
  }

  amountMatches(current, { amountCents, currency }) {
    return (
      amountCents === current.amountCents &&
      amountCents === current.orderAmountCents &&
      currency === current.currency &&
      currency === current.orderCurrency
    );
  }

  /** Comissão do afiliado do pedido, se ele ainda puder ganhar e não for o comprador (PAG-37). */
  async createCommission(db, order) {
    if (!order.affiliateId || order.affiliateId === order.userId) return;
    const data = await this.affiliates.findByUserId(db, order.affiliateId);
    if (!data) return;
    const affiliate = new Affiliate({
      id: data.userId,
      status: data.userStatus,
      code: data.code,
      commissionBps: data.commissionBps,
      affiliateStatus: data.status,
    });
    if (!affiliate.canEarn()) return;
    await this.affiliates.createCommission(db, {
      affiliateId: affiliate.id,
      orderId: order.orderId,
      baseCents: order.orderAmountCents,
      commissionBps: affiliate.commissionBps, // taxa copiada no momento da venda
      amountCents: affiliate.commissionFor(order.orderAmountCents),
    });
  }
}

module.exports = PaymentService;
