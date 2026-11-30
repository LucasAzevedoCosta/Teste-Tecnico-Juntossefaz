// Regras do pagamento depois do checkout. O banco é a fonte da verdade do status (ADR-004):
// o navegador só lê; o status muda só por gateway, simulação ou vencimento, sempre em applyResult.
const Affiliate = require('../domain/Affiliate');
const { newMerchantReference } = require('../domain/merchantReference');
const { requestPix } = require('./requestPix');
const { assertPaymentTransition } = require('../domain/paymentStatus');
const { NotFoundError, ConflictError, GatewayError } = require('../errors');

const UNIQUE_VIOLATION = '23505';
// Notificação mais velha (ou mais adiantada) que isso é recusada: evita replay (PAG-10).
const WEBHOOK_WINDOW_MS = 5 * 60 * 1000;
// O navegador consulta a cada 3 s, mas o gateway só a cada 15 s por pagamento (ARQ-20).
const GATEWAY_QUERY_INTERVAL_MS = 15 * 1000;

class PaymentService {
  constructor({
    transaction,
    payments,
    orders,
    affiliates,
    gateways,
    logger,
    clock,
    newReference = newMerchantReference,
  }) {
    Object.assign(this, { transaction, payments, orders, affiliates, gateways, logger });
    this.clock = clock ?? { now: () => new Date() };
    this.newReference = newReference;
    // Última consulta ao gateway por pagamento. Em memória basta: o app roda numa instância só.
    this.lastGatewayQuery = new Map();
  }

  /** Pagamento do próprio cliente; de outro cliente é 404, para nem confirmar que existe (PAG-19). */
  async getForOwner(userId, paymentId) {
    const payment = await this.payments.findForOwner(paymentId, userId);
    if (!payment) throw new NotFoundError('Pagamento não encontrado.');
    return payment;
  }

  /**
   * Usado pela página e pelo polling. Lê o banco; se o Pix venceu, marca expired (PAG-24).
   * Para gateway que guarda estado (Pagsmile), consulta o status no máximo a cada 15 s, porque o
   * webhook pode não chegar no ambiente local (ADR-015). O resultado passa pelo applyResult.
   */
  async refreshStatus(userId, paymentId) {
    const payment = await this.getForOwner(userId, paymentId);
    if (payment.status !== 'pending') {
      this.lastGatewayQuery.delete(payment.id); // não precisa mais consultar
      return payment;
    }

    if (payment.expiresAt && payment.expiresAt <= this.clock.now()) {
      // Antes de expirar, pergunta ao gateway: o cliente pode ter pago no último minuto (A3).
      if (payment.gatewayPaymentId && (await this.queryGateway(payment))) {
        return this.getForOwner(userId, paymentId);
      }
      await this.applyResult(payment.id, {
        status: 'expired',
        source: 'polling',
        eventKey: `expire:${payment.id}`,
      });
      return this.getForOwner(userId, paymentId);
    }

    if (payment.gatewayPaymentId && this.canQueryGateway(payment.id)) {
      const changed = await this.queryGateway(payment);
      if (changed) return this.getForOwner(userId, paymentId);
    }
    return payment;
  }

  canQueryGateway(paymentId) {
    const now = this.clock.now().getTime();
    const last = this.lastGatewayQuery.get(paymentId);
    if (last !== undefined && now - last < GATEWAY_QUERY_INTERVAL_MS) return false;
    this.lastGatewayQuery.set(paymentId, now);
    return true;
  }

  /** Pergunta ao gateway; falha de rede só gera log (a página continua com o status do banco). */
  async queryGateway(payment) {
    try {
      const gateway = this.gateways.get(payment.gateway);
      const result = await gateway.getPayment({
        gatewayPaymentId: payment.gatewayPaymentId,
        merchantReference: payment.merchantReference,
      });
      if (!result || result.status === 'pending') return false; // Juntos Se Faz devolve null
      const applied = await this.applyResult(payment.id, {
        status: result.status,
        amountCents: result.amountCents,
        currency: result.currency ?? payment.currency,
        source: 'polling',
        gatewayStatus: result.gatewayStatus,
        eventKey: `${payment.gateway}:${payment.gatewayPaymentId}:${result.gatewayStatus}`,
      });
      return applied.changed;
    } catch (err) {
      if (!(err instanceof GatewayError)) throw err;
      this.logger.warn({ paymentId: payment.id, code: err.code }, 'consulta ao gateway falhou');
      return false;
    }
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
   * Notificação (webhook) de um gateway. Ordem: assinatura -> leitura -> janela de tempo ->
   * pagamento conhecido -> applyResult (idempotente). Devolve { ok, reason }; ok=false vira 401.
   * A janela usa o "timestamp" do CORPO, que está dentro do HMAC: o "t" do cabeçalho não é
   * assinado pela Pagsmile, então um atacante poderia trocá-lo.
   */
  async handleWebhook(gatewayName, rawBody, headers) {
    const gateway = this.gateways.get(gatewayName);
    if (!gateway.verifyWebhook(rawBody, headers)) {
      this.logger.warn({ gateway: gatewayName }, 'webhook com assinatura inválida recusado');
      return { ok: false, reason: 'invalid_signature' };
    }
    const notification = gateway.parseNotification(rawBody);
    if (!notification) return { ok: false, reason: 'invalid_body' };

    // Daqui em diante a notificação é autêntica: sempre respondemos "success" para a Pagsmile
    // não reenviar, mesmo quando não há nada a fazer.
    const payment = await this.payments.findByReference(
      gatewayName,
      notification.merchantReference,
    );
    if (
      !payment ||
      (payment.gatewayPaymentId && payment.gatewayPaymentId !== notification.gatewayPaymentId)
    ) {
      this.logger.warn(
        { gateway: gatewayName, ref: notification.merchantReference },
        'webhook de pagamento desconhecido',
      );
      return { ok: true, reason: 'unknown_payment' };
    }

    // Fora da janela: pode ser replay OU um reenvio legítimo (a Pagsmile reenvia em 10, 30, 60...
    // minutos com o timestamp original). Não aplicamos o conteúdo antigo: perguntamos ao gateway
    // o status atual, que é seguro contra replay (PAG-10) e não perde pagamentos (A1).
    const age = notification.sentAt ? Math.abs(this.clock.now() - notification.sentAt) : Infinity;
    if (age > WEBHOOK_WINDOW_MS) {
      this.logger.warn(
        { gateway: gatewayName, sentAt: notification.sentAt },
        'webhook fora da janela: status conferido no gateway',
      );
      await this.queryGateway({
        id: payment.id,
        gateway: gatewayName,
        gatewayPaymentId: notification.gatewayPaymentId,
        merchantReference: notification.merchantReference,
        currency: 'BRL',
      });
      return { ok: true, reason: 'stale_reconciled' };
    }

    if (notification.status === 'pending') return { ok: true, reason: 'still_pending' };

    const result = await this.applyResult(payment.id, {
      status: notification.status,
      amountCents: notification.amountCents,
      currency: notification.currency,
      source: 'webhook',
      gatewayStatus: notification.gatewayStatus,
      eventKey: `${gatewayName}:${notification.gatewayPaymentId}:${notification.gatewayStatus}`,
    }).catch((err) => {
      if (err.status === 409) return { changed: false, reason: 'invalid_transition' };
      throw err;
    });
    return { ok: true, reason: result.reason ?? 'applied' };
  }

  /**
   * "Gerar novo Pix" para o mesmo pedido (PAG-24), em qualquer gateway. Vale quando o Pix venceu,
   * foi recusado/cancelado, ou quando o gateway falhou e o pagamento ficou sem Pix.
   * O índice parcial do banco garante no máximo um pagamento pending por pedido (PAG-03).
   */
  async retry(userId, paymentId, { gateway: gatewayName, customer }) {
    const gateway = this.gateways.get(gatewayName); // 400/503 antes de gravar qualquer coisa
    const now = this.clock.now();

    const created = await this.transaction(async (db) => {
      const current = await this.payments.lockById(db, paymentId);
      if (!current || current.userId !== userId) {
        throw new NotFoundError('Pagamento não encontrado.');
      }
      if (current.orderStatus !== 'pending') {
        throw new ConflictError('Este pedido não está mais aberto para pagamento.');
      }
      if (current.status === 'pending') {
        const vencido = current.expiresAt && current.expiresAt <= now;
        if (current.pixCode && !vencido && current.gateway === gateway.name) {
          throw new ConflictError(
            'Este Pix ainda está válido. Use o código da página.',
            'pix_valid',
          );
        }
        // Vencido vira expired; sem Pix ou troca de gateway vira cancelled. Sempre com evento.
        const to = vencido ? 'expired' : 'cancelled';
        assertPaymentTransition('pending', to);
        await this.payments.insertEvent(db, {
          paymentId: current.id,
          eventKey: `retry:${current.id}:${to}`,
          source: 'api',
          fromStatus: 'pending',
          toStatus: to,
        });
        await this.payments.setStatus(db, current.id, 'pending', to);
      }

      try {
        const payment = await this.payments.create(db, {
          orderId: current.orderId,
          gateway: gateway.name,
          merchantReference: this.newReference(),
          amountCents: current.orderAmountCents,
        });
        return {
          paymentId: payment.id,
          merchantReference: payment.merchantReference,
          amountCents: payment.amountCents,
        };
      } catch (err) {
        if (err.code === UNIQUE_VIOLATION) {
          // Outro Pix pending já existe para o pedido (ex.: "Gerar novo Pix" clicado duas vezes).
          throw new ConflictError(
            'Já existe um Pix aguardando pagamento para este pedido.',
            'pending_exists',
          );
        }
        throw err;
      }
    });

    return requestPix({ gateway, payments: this.payments, logger: this.logger }, created, {
      id: userId,
      name: customer.name,
      cpf: customer.cpf,
    });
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
      if (current.status !== 'pending') {
        if (status === 'approved' && current.status !== 'approved') {
          // Dinheiro pode ter entrado num pagamento que já demos como vencido/cancelado.
          this.logger.error(
            { paymentId, currentStatus: current.status, source, gatewayStatus },
            'ALERTA: aprovação recebida para pagamento que não está pending; conciliar/estornar',
          );
        }
        return { changed: false, reason: 'not_pending' };
      }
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
        // Regra 5: pagamento approved e pedido paid juntos, ou nada (ROLLBACK).
        if (!(await this.orders.markPaid(db, current.orderId))) {
          throw new ConflictError(
            'O pedido não está mais aberto para pagamento.',
            'order_not_open',
          );
        }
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
