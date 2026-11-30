// CheckoutService com dependências falsas: sem banco, sem rede, sem Express (ARQ-02).
const CheckoutService = require('../../../src/services/CheckoutService');
const { GatewayError, ValidationError, ConflictError } = require('../../../src/errors');

const USER = 'user-1';
const AFFILIATE = 'affiliate-1';

function setup({
  openPayments = [],
  cartItems,
  paid = [],
  affiliate = null,
  gatewayResult,
  gatewayError,
  pendingPayment = null,
} = {}) {
  const log = []; // ordem dos acontecimentos, para provar o COMMIT antes do HTTP (ARQ-03)
  const created = { orders: [], items: [], payments: [], commissions: [] };

  const transaction = async (fn) => {
    log.push('BEGIN');
    const result = await fn({ name: 'client' });
    log.push('COMMIT');
    return result;
  };
  const cart = {
    lockForCheckout: jest.fn(
      async () =>
        cartItems ?? [
          { id: 'p1', title: 'Pix sem Mistério', priceCents: 790, active: true },
          { id: 'p2', title: 'Contos de Bolso', priceCents: 350, active: true },
        ],
    ),
    clear: jest.fn(async () => log.push('clear-cart')),
  };
  const orders = {
    paidProductIds: jest.fn(async () => paid),
    findRecentPendingPayment: jest.fn(async () => pendingPayment),
    openPendingPayments: jest.fn(async () => openPayments),
    create: jest.fn(async (_db, data) => {
      created.orders.push(data);
      return 'order-1';
    }),
    addItem: jest.fn(async (_db, orderId, item) => created.items.push({ orderId, ...item })),
  };
  const payments = {
    create: jest.fn(async (_db, data) => {
      created.payments.push(data);
      return { id: 'payment-1', ...data };
    }),
    attachPix: jest.fn(async (id, data) => log.push(['attach', id, data])),
  };
  const affiliates = { findByCode: jest.fn(async () => affiliate) };
  const gateway = {
    name: 'juntossefaz',
    createPayment: jest.fn(async () => {
      log.push('HTTP');
      if (gatewayError) throw gatewayError;
      return (
        gatewayResult ?? {
          gatewayPaymentId: 'payments_1',
          status: 'pending',
          pixCode: 'PIX',
          qrUrl: null,
          expiresAt: null,
          gatewayResponse: { id: 'payments_1', cpf: '11032341882' },
        }
      );
    }),
  };
  const gateways = { get: jest.fn(() => gateway) };
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

  const service = new CheckoutService({
    transaction,
    cart,
    orders,
    payments,
    affiliates,
    gateways,
    logger,
    newReference: () => 'estante-ref-1',
  });
  return { service, log, created, cart, orders, payments, gateway, gateways };
}

const input = (extra = {}) => ({
  userId: USER,
  gateway: 'juntossefaz',
  customer: { name: 'Ana', email: 'ana@estante.dev', cpf: null },
  ...extra,
});

describe('CheckoutService (REQ-12)', () => {
  test('total com os preços do banco e itens congelados (PAG-02)', async () => {
    const { service, created } = setup();
    await service.checkout(input());
    expect(created.orders[0]).toEqual({ userId: USER, affiliateId: null, amountCents: 1140 });
    expect(created.items).toEqual([
      { orderId: 'order-1', productId: 'p1', unitPriceCents: 790, title: 'Pix sem Mistério' },
      { orderId: 'order-1', productId: 'p2', unitPriceCents: 350, title: 'Contos de Bolso' },
    ]);
    expect(created.payments[0]).toEqual({
      orderId: 'order-1',
      gateway: 'juntossefaz',
      merchantReference: 'estante-ref-1',
      amountCents: 1140,
    });
  });

  test('grava tudo e faz COMMIT antes de chamar o gateway (ARQ-03)', async () => {
    const { service, log } = setup();
    await service.checkout(input());
    expect(log.slice(0, 4)).toEqual(['BEGIN', 'clear-cart', 'COMMIT', 'HTTP']);
  });

  test('gateway inválido ou indisponível falha antes de gravar qualquer coisa', async () => {
    const { service, gateways, orders } = setup();
    gateways.get.mockImplementation(() => {
      throw new GatewayError('Pix via Pagsmile indisponível no momento.', { status: 503 });
    });
    await expect(service.checkout(input({ gateway: 'pagsmile' }))).rejects.toBeInstanceOf(
      GatewayError,
    );
    expect(orders.create).not.toHaveBeenCalled();
  });

  test('guarda o Pix com a resposta sanitizada, sem CPF (PAG-30)', async () => {
    const { service, payments } = setup();
    const result = await service.checkout(input());
    expect(result).toEqual({ paymentId: 'payment-1' });
    const [, data] = payments.attachPix.mock.calls[0];
    expect(data).toMatchObject({ gatewayPaymentId: 'payments_1', pixCode: 'PIX' });
    expect(JSON.stringify(data.gatewayResponse)).not.toContain('11032341882');
  });

  test('envia o CPF ao gateway, mas ele não aparece em nada gravado', async () => {
    const { service, gateway, created } = setup();
    await service.checkout(
      input({ customer: { name: 'Ana', email: 'a@x.com', cpf: '11032341882' } }),
    );
    expect(gateway.createPayment).toHaveBeenCalledWith({
      merchantReference: 'estante-ref-1',
      amountCents: 1140,
      customer: { id: USER, name: 'Ana', cpf: '11032341882' },
    });
    expect(JSON.stringify(created)).not.toContain('11032341882');
  });

  test('falha do gateway deixa o pagamento pending sem Pix e devolve a mensagem', async () => {
    const error = new GatewayError('Pagamento indisponível no momento. Tente o outro método.', {
      status: 503,
    });
    const { service, payments } = setup({ gatewayError: error });
    const result = await service.checkout(input());
    expect(result).toEqual({ paymentId: 'payment-1', error: error.message });
    expect(payments.attachPix).not.toHaveBeenCalled();
  });

  test('erro inesperado do gateway sobe (não é engolido)', async () => {
    const { service } = setup({ gatewayError: new TypeError('bug') });
    await expect(service.checkout(input())).rejects.toBeInstanceOf(TypeError);
  });

  test('carrinho vazio sem pagamento recente: ValidationError', async () => {
    const { service } = setup({ cartItems: [] });
    await expect(service.checkout(input())).rejects.toBeInstanceOf(ValidationError);
  });

  test('clique duplo: carrinho já esvaziado devolve o pagamento recém-criado (PAG-03)', async () => {
    const { service, orders, gateway } = setup({ cartItems: [], pendingPayment: 'payment-9' });
    await expect(service.checkout(input())).resolves.toEqual({ paymentId: 'payment-9' });
    expect(orders.create).not.toHaveBeenCalled();
    expect(gateway.createPayment).not.toHaveBeenCalled();
  });

  test('itens inativos ou já comprados ficam fora; se não sobrar nada, ConflictError', async () => {
    const { service, created } = setup({
      cartItems: [
        { id: 'p1', title: 'A', priceCents: 790, active: true },
        { id: 'p2', title: 'B', priceCents: 350, active: false },
        { id: 'p3', title: 'C', priceCents: 500, active: true },
      ],
      paid: ['p3'],
    });
    await service.checkout(input());
    expect(created.orders[0].amountCents).toBe(790);

    const nothingLeft = setup({
      cartItems: [{ id: 'p3', title: 'C', priceCents: 500, active: true }],
      paid: ['p3'],
    });
    await expect(nothingLeft.service.checkout(input())).rejects.toBeInstanceOf(ConflictError);
  });

  describe('e-book já num pedido em aberto (M4)', () => {
    test('item com Pix aguardando em outro pedido não entra num pedido novo', async () => {
      const { service, created } = setup({
        openPayments: [{ productId: 'p2', paymentId: 'payment-antigo' }],
      });
      await service.checkout(input());
      expect(created.orders[0].amountCents).toBe(790); // só p1
      expect(created.items.map((i) => i.productId)).toEqual(['p1']);
    });

    test('se todos já estão num pedido em aberto, devolve aquele Pix e não cria nada', async () => {
      const { service, orders, gateway, cart } = setup({
        openPayments: [
          { productId: 'p1', paymentId: 'payment-antigo' },
          { productId: 'p2', paymentId: 'payment-antigo' },
        ],
      });
      await expect(service.checkout(input())).resolves.toEqual({ paymentId: 'payment-antigo' });
      expect(orders.create).not.toHaveBeenCalled();
      expect(gateway.createPayment).not.toHaveBeenCalled();
      expect(cart.clear).toHaveBeenCalled();
    });
  });

  describe('afiliado', () => {
    const active = { userId: AFFILIATE, status: 'active', userStatus: 'active' };

    test('código válido de outra pessoa entra no pedido', async () => {
      const { service, created } = setup({ affiliate: active });
      await service.checkout(input({ affiliateCode: 'parceiro-teste' }));
      expect(created.orders[0].affiliateId).toBe(AFFILIATE);
    });

    test('o próprio código é ignorado (PAG-37)', async () => {
      const { service, created } = setup({ affiliate: { ...active, userId: USER } });
      await service.checkout(input({ affiliateCode: 'meu-codigo' }));
      expect(created.orders[0].affiliateId).toBeNull();
    });

    test('afiliado suspenso ou bloqueado é ignorado', async () => {
      for (const affiliate of [
        { ...active, status: 'suspended' },
        { ...active, userStatus: 'blocked' },
      ]) {
        const { service, created } = setup({ affiliate });
        await service.checkout(input({ affiliateCode: 'parceiro-teste' }));
        expect(created.orders[0].affiliateId).toBeNull();
      }
    });
  });
});
