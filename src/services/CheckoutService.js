// Checkout: carrinho -> pedido + itens + pagamento pending -> Pix no gateway escolhido.
// Regra de ouro 6: a transação fecha (COMMIT) ANTES da chamada HTTP ao gateway (ARQ-03).
const { sumCents } = require('../domain/money');
const { newMerchantReference } = require('../domain/merchantReference');
const { requestPix } = require('./requestPix');
const { ValidationError, ConflictError } = require('../errors');

class CheckoutService {
  constructor({
    transaction,
    cart,
    orders,
    payments,
    affiliates,
    gateways,
    logger,
    newReference = newMerchantReference,
  }) {
    Object.assign(this, { transaction, cart, orders, payments, affiliates, gateways, logger });
    this.newReference = newReference;
  }

  /**
   * @param {{ userId: string, gateway: string, customer: { name: string, email: string, cpf?: string },
   *           affiliateCode?: string }} input
   * @returns {Promise<{ paymentId: string, error?: string }>}
   */
  async checkout({ userId, gateway: gatewayName, customer, affiliateCode }) {
    // Gateway inválido (400) ou sem credencial (503) falha antes de gravar qualquer coisa.
    const gateway = this.gateways.get(gatewayName);

    // 1) Tudo no banco, numa transação curta.
    const created = await this.transaction(async (db) => {
      const cartItems = await this.cart.lockForCheckout(db, userId);
      if (cartItems.length === 0) {
        // Clique duplo: o primeiro checkout já esvaziou o carrinho; devolve o mesmo pagamento.
        const recent = await this.orders.findRecentPendingPayment(db, userId);
        if (recent) return { reused: true, paymentId: recent };
        throw new ValidationError('Seu carrinho está vazio.');
      }

      const active = cartItems.filter((item) => item.active);
      const bought = new Set(
        await this.orders.paidProductIds(
          userId,
          active.map((item) => item.id),
          db,
        ),
      );
      const notBought = active.filter((item) => !bought.has(item.id));
      // E-book que já está num pedido em aberto com Pix aguardando não entra num pedido novo:
      // o cliente pagaria duas vezes pelo mesmo livro (achado M4 da revisão).
      const open = await this.orders.openPendingPayments(
        db,
        userId,
        notBought.map((item) => item.id),
      );
      const inOpenOrder = new Set(open.map((row) => row.productId));
      const items = notBought.filter((item) => !inOpenOrder.has(item.id));
      if (items.length === 0 && open.length > 0) {
        await this.cart.clear(db, userId);
        return { reused: true, paymentId: open[0].paymentId };
      }
      if (items.length === 0) {
        throw new ConflictError(
          'Nenhum item do carrinho está disponível para compra.',
          'nothing_to_buy',
        );
      }

      // Preço SEMPRE do banco; nada vem do navegador (PAG-02).
      const amountCents = sumCents(items.map((item) => item.priceCents));
      const affiliateId = await this.resolveAffiliate(db, affiliateCode, userId);
      const orderId = await this.orders.create(db, { userId, affiliateId, amountCents });
      for (const item of items) {
        await this.orders.addItem(db, orderId, {
          productId: item.id,
          unitPriceCents: item.priceCents,
          title: item.title,
        });
      }
      const payment = await this.payments.create(db, {
        orderId,
        gateway: gateway.name,
        merchantReference: this.newReference(),
        amountCents,
      });
      await this.cart.clear(db, userId);
      return { paymentId: payment.id, merchantReference: payment.merchantReference, amountCents };
    });

    if (created.reused) return { paymentId: created.paymentId };

    // 2) Depois do COMMIT, a chamada ao gateway.
    return requestPix({ gateway, payments: this.payments, logger: this.logger }, created, {
      id: userId,
      name: customer.name,
      cpf: customer.cpf,
    });
  }

  /** Afiliado só vale se existir, estiver ativo e não for o próprio comprador (PAG-37). */
  async resolveAffiliate(db, code, buyerId) {
    if (!code) return null;
    const affiliate = await this.affiliates.findByCode(db, code);
    if (!affiliate) return null;
    if (affiliate.userId === buyerId) return null;
    if (affiliate.status !== 'active' || affiliate.userStatus !== 'active') return null;
    return affiliate.userId;
  }
}

module.exports = CheckoutService;
