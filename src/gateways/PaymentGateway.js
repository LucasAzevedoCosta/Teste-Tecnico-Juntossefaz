// Contrato comum dos gateways (padrão Strategy, ADR-005). O PaymentService só conhece estes
// métodos e nunca sabe se está falando com o Juntos Se Faz ou com a Pagsmile.
//
// createPayment({ merchantReference, amountCents, customer })
//   -> { gatewayPaymentId, status, pixCode, qrUrl, expiresAt, gatewayResponse }
// getPayment({ gatewayPaymentId, merchantReference }) -> { status, amountCents, gatewayStatus } | null
// simulate(gatewayPaymentId, 'approve' | 'decline')  -> { status, gatewayStatus }   (só Juntos Se Faz)
// verifyWebhook(rawBody, headers)                     -> boolean                     (só Pagsmile)
// isConfigured()                                      -> boolean
// mapStatus(gatewayStatus)                            -> status interno
//
// "status" é sempre um status interno: pending, approved, declined, cancelled, expired, refunded.
// "gatewayResponse" só leva campos seguros (lista fechada), nunca CPF (ADR-018).

class PaymentGateway {
  constructor({ name, label, logger }) {
    this.name = name;
    this.label = label;
    this.logger = logger;
  }

  isConfigured() {
    return false;
  }

  async createPayment() {
    throw new Error(`${this.name}: createPayment não implementado`);
  }

  async getPayment() {
    return null;
  }

  async simulate() {
    throw new Error(`${this.name} não permite simular pagamentos`);
  }

  verifyWebhook() {
    return false;
  }

  /** Traduz o status do gateway pela tabela do adapter; desconhecido vira pending e gera aviso (PAG-14). */
  translateStatus(table, gatewayStatus) {
    if (Object.hasOwn(table, gatewayStatus)) return table[gatewayStatus];
    this.logger.warn(
      { gateway: this.name, gatewayStatus },
      'status desconhecido do gateway; mantido como pending',
    );
    return 'pending';
  }
}

module.exports = PaymentGateway;
