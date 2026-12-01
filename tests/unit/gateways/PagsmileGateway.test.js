const nock = require('nock');
const PagsmileGateway = require('../../../src/gateways/PagsmileGateway');
const { GatewayError, ValidationError } = require('../../../src/errors');
const tradePay = require('../../fixtures/pagsmile/trade-pay-200.json');
const tradeQuery = require('../../fixtures/pagsmile/trade-query-200.json');
const duplicate = require('../../fixtures/pagsmile/duplicate-out-trade-no.json');
const invalidCredential = require('../../fixtures/pagsmile/invalid-credential.json');

const BASE = 'https://pagsmile.test';
const API = nock(BASE);
const NOW = new Date('2026-11-30T15:04:05.000Z');
const clock = { now: () => new Date(NOW) };

const BASIC = `Basic ${Buffer.from('app-teste:chave-teste').toString('base64')}`;

function makeGateway(overrides = {}) {
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const gateway = new PagsmileGateway({
    baseUrl: BASE,
    appId: 'app-teste',
    securityKey: 'chave-teste',
    webhookSecret: 'segredo-webhook',
    notifyUrl: 'https://estante.test/api/webhooks/pagsmile',
    timeoutMs: 100,
    clock,
    logger,
    ...overrides,
  });
  return { gateway, logger };
}

const order = {
  merchantReference: 'estante-3f1c2b9e-0000-4000-8000-000000000001',
  amountCents: 3990,
  customer: { id: 'user-1', name: 'Test User Name', cpf: '11032341882' },
};

beforeAll(() => nock.disableNetConnect());
afterEach(() => nock.cleanAll());
afterAll(() => nock.enableNetConnect());

describe('PagsmileGateway', () => {
  test('nome, rótulo e configuração (precisa de app_id e security_key)', () => {
    expect(makeGateway().gateway.name).toBe('pagsmile');
    expect(makeGateway().gateway.label).toBe('Pix via Pagsmile');
    expect(makeGateway().gateway.isConfigured()).toBe(true);
    expect(makeGateway({ appId: undefined }).gateway.isConfigured()).toBe(false);
    expect(makeGateway({ securityKey: undefined }).gateway.isConfigured()).toBe(false);
  });

  describe('createPayment (POST /trade/pay)', () => {
    test('envia Basic auth, order_amount em texto, timestamp e out_trade_no (PAG-22, PAG-23)', async () => {
      let sent;
      const scope = API.post('/trade/pay', (body) => {
        sent = body;
        return true;
      })
        .matchHeader('authorization', BASIC)
        .reply(200, tradePay);

      await makeGateway().gateway.createPayment(order);

      expect(scope.isDone()).toBe(true);
      expect(sent).toEqual({
        app_id: 'app-teste',
        method: 'PIX',
        out_trade_no: order.merchantReference,
        notify_url: 'https://estante.test/api/webhooks/pagsmile',
        timestamp: '2026-11-30 15:04:05', // UTC, o mesmo fuso do servidor da Pagsmile
        subject: 'Estante Pix',
        order_amount: '39.90',
        order_currency: 'BRL',
        buyer_id: 'user-1',
        customer: { name: 'Test User Name', identify: { type: 'CPF', number: '11032341882' } },
      });
      expect(sent.timestamp).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    });

    test('devolve o Pix no formato interno, com expires_at = agora + expired (PAG-31)', async () => {
      API.post('/trade/pay').reply(200, tradePay);
      const result = await makeGateway().gateway.createPayment(order);

      expect(result).toEqual({
        gatewayPaymentId: tradePay.trade_no,
        status: 'pending',
        pixCode: tradePay.qr_code,
        qrUrl: tradePay.qr_code_url,
        expiresAt: new Date('2026-11-30T17:04:05.000Z'), // 7200 s = 2 horas
        gatewayResponse: {
          code: '10000',
          trade_no: tradePay.trade_no,
          out_trade_no: tradePay.out_trade_no,
          trade_status: 'PROCESSING',
          expired: '7200',
        },
      });
    });

    test('a resposta guardada não leva a imagem do QR nem dados do cliente (ADR-018)', async () => {
      API.post('/trade/pay').reply(200, { ...tradePay, customer: { identify: { number: '1' } } });
      const { gatewayResponse } = await makeGateway().gateway.createPayment(order);
      expect(gatewayResponse).not.toHaveProperty('qr_code_img');
      expect(gatewayResponse).not.toHaveProperty('customer');
    });

    test('sem "expired" na resposta, expires_at fica nulo e gera aviso', async () => {
      const { expired: _sem, ...semValidade } = tradePay;
      API.post('/trade/pay').reply(200, semValidade);
      const { gateway, logger } = makeGateway();
      const result = await gateway.createPayment(order);
      expect(result.expiresAt).toBeNull();
      expect(logger.warn).toHaveBeenCalled();
    });

    test('sem CPF válido do cliente, nem chama o gateway', async () => {
      await expect(
        makeGateway().gateway.createPayment({ ...order, customer: { id: 'u', name: 'A' } }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(
        makeGateway().gateway.createPayment({
          ...order,
          customer: { id: 'u', name: 'A', cpf: '123' },
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    test.each([
      ['HTTP 400', 400],
      ['HTTP 200', 200],
    ])('duplicate-out_trade_no com %s vira GatewayError 409 (PAG-04)', async (_rotulo, status) => {
      API.post('/trade/pay').reply(status, duplicate);
      await expect(makeGateway().gateway.createPayment(order)).rejects.toMatchObject({
        status: 409,
        code: 'duplicate_reference',
        gateway: 'pagsmile',
      });
    });

    test('outro erro de negócio vira GatewayError 502', async () => {
      API.post('/trade/pay').reply(200, { code: '40001', msg: 'Business Failed', sub_code: 'x' });
      await expect(makeGateway().gateway.createPayment(order)).rejects.toMatchObject({
        status: 502,
        code: 'gateway_rejected',
      });
    });

    test('credencial errada (resposta real: HTTP 200, 40002 invalid-signature) vira 503 indisponível', async () => {
      API.post('/trade/pay').reply(200, invalidCredential);
      const { gateway, logger } = makeGateway();
      await expect(gateway.createPayment(order)).rejects.toMatchObject({
        status: 503,
        code: 'gateway_unavailable',
        message: 'Pagamento indisponível no momento. Tente o outro método.',
      });
      expect(logger.error).toHaveBeenCalledWith(
        expect.anything(),
        expect.stringMatching(/PAGSMILE_APP_ID/),
      );
    });

    test('401 vira GatewayError 503 indisponível', async () => {
      API.post('/trade/pay').reply(401, { code: '40100', msg: 'Unauthorized' });
      await expect(makeGateway().gateway.createPayment(order)).rejects.toMatchObject({
        status: 503,
        code: 'gateway_unavailable',
      });
    });

    test('timeout na criação vira 503 e não repete o POST (PAG-16, PAG-17)', async () => {
      API.post('/trade/pay').delay(500).reply(200, tradePay);
      API.post('/trade/pay').reply(200, tradePay);
      const promise = makeGateway().gateway.createPayment(order);
      await expect(promise).rejects.toBeInstanceOf(GatewayError);
      await expect(promise).rejects.toMatchObject({ status: 503, code: 'gateway_timeout' });
      expect(nock.pendingMocks()).toHaveLength(1);
    });
  });

  describe('getPayment (POST /trade/query)', () => {
    test('consulta pelo out_trade_no e trade_no, com Basic auth e timestamp', async () => {
      let sent;
      API.post('/trade/query', (body) => {
        sent = body;
        return true;
      })
        .matchHeader('authorization', BASIC)
        .reply(200, tradeQuery);

      await makeGateway().gateway.getPayment({
        gatewayPaymentId: tradePay.trade_no,
        merchantReference: order.merchantReference,
      });

      expect(sent).toEqual({
        app_id: 'app-teste',
        out_trade_no: order.merchantReference,
        trade_no: tradePay.trade_no,
        timestamp: '2026-11-30 15:04:05',
      });
    });

    test('order_amount numérico vira centavos inteiros (PAG-32)', async () => {
      API.post('/trade/query').reply(200, tradeQuery);
      await expect(
        makeGateway().gateway.getPayment({ merchantReference: order.merchantReference }),
      ).resolves.toEqual({
        status: 'pending',
        amountCents: 100,
        currency: 'BRL',
        gatewayStatus: 'PROCESSING',
      });
    });

    test('order_amount em texto também vira centavos', async () => {
      API.post('/trade/query').reply(200, {
        ...tradeQuery,
        trade_status: 'SUCCESS',
        order_amount: '39.90',
      });
      await expect(
        makeGateway().gateway.getPayment({ merchantReference: order.merchantReference }),
      ).resolves.toEqual({
        status: 'approved',
        amountCents: 3990,
        currency: 'BRL',
        gatewayStatus: 'SUCCESS',
      });
    });

    test('order_amount ausente vira amountCents null (a aprovação recusa), sem quebrar', async () => {
      const { order_amount: _sem, ...semValor } = { ...tradeQuery, trade_status: 'SUCCESS' };
      API.post('/trade/query').reply(200, semValor);
      await expect(
        makeGateway().gateway.getPayment({ merchantReference: order.merchantReference }),
      ).resolves.toMatchObject({ status: 'approved', amountCents: null });
    });

    test('recusa com refuse_detail vira declined', async () => {
      API.post('/trade/query').reply(200, {
        ...tradeQuery,
        trade_status: 'FAILED',
        refuse_detail: 'Payment refused',
      });
      const result = await makeGateway().gateway.getPayment({
        merchantReference: order.merchantReference,
      });
      expect(result.status).toBe('declined');
    });

    test('consulta pode repetir uma vez depois de timeout (é segura, PAG-17)', async () => {
      API.post('/trade/query').delay(500).reply(200, tradeQuery);
      API.post('/trade/query').reply(200, tradeQuery);
      await expect(
        makeGateway().gateway.getPayment({ merchantReference: order.merchantReference }),
      ).resolves.toMatchObject({ status: 'pending' });
      expect(nock.pendingMocks()).toHaveLength(0);
    });

    test('create_time 3 horas à frente não afeta a validade calculada por nós (PAG-33)', async () => {
      API.post('/trade/pay').reply(200, { ...tradePay, create_time: '2026-11-30 18:04:05' });
      const { expiresAt } = await makeGateway().gateway.createPayment(order);
      expect(expiresAt.getTime() - NOW.getTime()).toBe(7200 * 1000);
    });
  });

  describe('mapeamento de status (PAG-14)', () => {
    test.each([
      ['PROCESSING', 'pending'],
      ['SUCCESS', 'approved'],
      ['CANCEL', 'cancelled'],
      ['REFUNDED', 'refunded'],
    ])('%s -> %s', (gatewayStatus, expected) => {
      expect(makeGateway().gateway.mapStatus(gatewayStatus)).toBe(expected);
    });

    test('status desconhecido mantém pending e loga aviso', () => {
      const { gateway, logger } = makeGateway();
      expect(gateway.mapStatus('CHARGEBACK')).toBe('pending');
      expect(logger.warn).toHaveBeenCalled();
    });
  });

  test('não permite simular pagamento (o sandbox não tem simulação)', async () => {
    await expect(makeGateway().gateway.simulate('x', 'approve')).rejects.toThrow(/simular/);
  });
});
