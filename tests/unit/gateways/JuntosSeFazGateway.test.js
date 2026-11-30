const nock = require('nock');
const JuntosSeFazGateway = require('../../../src/gateways/JuntosSeFazGateway');
const { GatewayError } = require('../../../src/errors');
const created = require('../../fixtures/juntossefaz/create-payment-201.json');
const approved = require('../../fixtures/juntossefaz/approve-200.json');
const errors = require('../../fixtures/juntossefaz/errors.json');

const BASE = 'https://jsf.test/gateway/api/v1';
const API = nock(BASE.replace('/gateway/api/v1', '')); // nock usa a origem; o caminho vai em cada rota
const PATH = '/gateway/api/v1';

function makeGateway(overrides = {}) {
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const gateway = new JuntosSeFazGateway({
    baseUrl: BASE,
    token: 'token-de-teste',
    timeoutMs: 100,
    logger,
    ...overrides,
  });
  return { gateway, logger };
}

const order = {
  merchantReference: 'estante-3f1c2b9e-0000-4000-8000-000000000001',
  amountCents: 3990,
};

beforeAll(() => nock.disableNetConnect()); // nenhum teste chama a rede de verdade (ARQ-13)
afterEach(() => nock.cleanAll());
afterAll(() => nock.enableNetConnect());

describe('JuntosSeFazGateway', () => {
  test('nome, rótulo e configuração', () => {
    expect(makeGateway().gateway.name).toBe('juntossefaz');
    expect(makeGateway().gateway.label).toBe('Pix via Juntos Se Faz');
    expect(makeGateway().gateway.isConfigured()).toBe(true);
    expect(makeGateway({ token: undefined }).gateway.isConfigured()).toBe(false);
  });

  describe('createPayment', () => {
    test('envia amount em reais (número), Bearer token e reference (PAG-23)', async () => {
      const scope = API.post(`${PATH}/payments`, (body) => {
        expect(body).toEqual({
          amount: 39.9,
          currency: 'BRL',
          reference: order.merchantReference,
          method: 'pix',
          description: 'Estante Pix',
        });
        return true;
      })
        .matchHeader('authorization', 'Bearer token-de-teste')
        .matchHeader('content-type', /application\/json/)
        .reply(201, created);

      const result = await makeGateway().gateway.createPayment(order);

      expect(scope.isDone()).toBe(true);
      expect(result).toEqual({
        gatewayPaymentId: 'payments_0123456789abcdef',
        status: 'pending',
        pixCode: 'SIMULATED_PIX_NOT_PAYABLE_payments_0123456789abcdef',
        qrUrl: null,
        expiresAt: null,
        gatewayResponse: {
          id: 'payments_0123456789abcdef',
          status: 'pending',
          environment: 'staging',
          simulated: true,
          created_at: '2026-11-30T12:00:00.000Z',
        },
      });
    });

    test('não envia CPF nem e-mail do cliente ao gateway (ADR-018)', async () => {
      API.post(`${PATH}/payments`, (body) => {
        expect(JSON.stringify(body)).not.toMatch(/cpf|11032341882|@/);
        return true;
      }).reply(201, created);
      await makeGateway().gateway.createPayment({
        ...order,
        customer: { name: 'Ana', email: 'ana@estante.dev', cpf: '11032341882' },
      });
    });

    test('timeout na criação não repete o POST (PAG-16, PAG-17)', async () => {
      // Dois interceptadores: o primeiro demora (timeout); o segundo só seria usado por uma repetição.
      API.post(`${PATH}/payments`).delay(500).reply(201, created);
      API.post(`${PATH}/payments`).reply(201, created);

      const promise = makeGateway().gateway.createPayment(order);
      await expect(promise).rejects.toBeInstanceOf(GatewayError);
      await expect(promise).rejects.toMatchObject({
        status: 503,
        code: 'gateway_timeout',
        message: 'Demorou mais que o esperado. Tente gerar o Pix de novo.',
      });
      // O segundo continua sem uso: nenhum segundo POST, que poderia gerar cobrança dupla.
      expect(nock.pendingMocks()).toHaveLength(1);
    });
  });

  describe('tradução de erros em GatewayError com mensagem amigável (PAG-15)', () => {
    test.each([
      [401, errors.invalid_token, 503, 'gateway_unavailable', /indisponível no momento/],
      [503, errors.sandbox_unavailable, 503, 'gateway_unavailable', /indisponível no momento/],
      [422, errors.invalid_amount, 502, 'gateway_rejected', /Não foi possível gerar o Pix/],
      [500, errors.request_error, 502, 'gateway_error', /Não foi possível falar/],
      [400, errors.request_error, 502, 'gateway_error', /Não foi possível falar/],
    ])('HTTP %i vira GatewayError %i', async (httpStatus, body, status, code, message) => {
      API.post(`${PATH}/payments`).reply(httpStatus, body);
      const promise = makeGateway().gateway.createPayment(order);
      await expect(promise).rejects.toBeInstanceOf(GatewayError);
      await expect(promise).rejects.toMatchObject({ status, code, gateway: 'juntossefaz' });
      await expect(promise).rejects.toThrow(message);
    });

    test('429 pede para aguardar e repassa o Retry-After', async () => {
      API.post(`${PATH}/payments`).reply(429, errors.rate_limited, { 'Retry-After': '30' });
      await expect(makeGateway().gateway.createPayment(order)).rejects.toMatchObject({
        status: 503,
        code: 'gateway_rate_limited',
        retryAfter: 30,
        message: 'Muitas tentativas. Aguarde alguns segundos.',
      });
    });

    test('401 gera log de configuração, sem expor o token', async () => {
      API.post(`${PATH}/payments`).reply(401, errors.invalid_token);
      const { gateway, logger } = makeGateway();
      await expect(gateway.createPayment(order)).rejects.toBeInstanceOf(GatewayError);
      expect(logger.error).toHaveBeenCalled();
      expect(JSON.stringify(logger.error.mock.calls)).not.toContain('token-de-teste');
    });

    test('falha de rede vira GatewayError 503', async () => {
      // Cliente HTTP falso que falha como uma conexão recusada (o replyWithError do nock 14
      // deixa o erro sem tratamento quando outros testes com timeout rodam no mesmo processo).
      const http = {
        request: async () => {
          throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
        },
      };
      await expect(makeGateway({ http }).gateway.createPayment(order)).rejects.toMatchObject({
        status: 503,
        code: 'gateway_unavailable',
      });
    });
  });

  describe('simulate (botão "Simular pagamento", ADR-021)', () => {
    test('approve chama /payments/:id/approve e devolve approved', async () => {
      const scope = API.post(`${PATH}/payments/payments_0123456789abcdef/approve`)
        .matchHeader('authorization', 'Bearer token-de-teste')
        .reply(200, approved);
      await expect(
        makeGateway().gateway.simulate('payments_0123456789abcdef', 'approve'),
      ).resolves.toEqual({ status: 'approved', gatewayStatus: 'approved' });
      expect(scope.isDone()).toBe(true);
    });

    test('decline chama /payments/:id/decline e devolve declined', async () => {
      API.post(`${PATH}/payments/payments_0123456789abcdef/decline`).reply(200, {
        ...approved,
        status: 'declined',
      });
      await expect(
        makeGateway().gateway.simulate('payments_0123456789abcdef', 'decline'),
      ).resolves.toEqual({ status: 'declined', gatewayStatus: 'declined' });
    });

    test('resultado desconhecido é recusado sem chamar o gateway', async () => {
      await expect(makeGateway().gateway.simulate('payments_x', 'refund')).rejects.toThrow(
        /approve ou decline/,
      );
    });

    test('id com caracteres estranhos é recusado (não monta URL com ele)', async () => {
      await expect(makeGateway().gateway.simulate('../balance', 'approve')).rejects.toThrow(/id/i);
    });
  });

  describe('mapeamento de status (PAG-14)', () => {
    test.each([
      ['pending', 'pending'],
      ['approved', 'approved'],
      ['confirmed', 'approved'],
      ['captured', 'approved'],
      ['declined', 'declined'],
      ['failed', 'declined'],
      ['cancelled', 'cancelled'],
      ['expired', 'expired'],
      ['refunded', 'refunded'],
    ])('%s -> %s', (gatewayStatus, expected) => {
      expect(makeGateway().gateway.mapStatus(gatewayStatus)).toBe(expected);
    });

    test('status desconhecido mantém pending e loga aviso', () => {
      const { gateway, logger } = makeGateway();
      expect(gateway.mapStatus('updated')).toBe('pending');
      expect(logger.warn).toHaveBeenCalledWith(
        expect.objectContaining({ gateway: 'juntossefaz', gatewayStatus: 'updated' }),
        expect.any(String),
      );
    });
  });

  test('getPayment devolve null: o gateway não guarda estado, o banco é a verdade (ADR-004)', async () => {
    await expect(
      makeGateway().gateway.getPayment({ gatewayPaymentId: 'payments_x' }),
    ).resolves.toBeNull();
  });

  test('health: true com GET /health ok, false com erro', async () => {
    API.get(`${PATH}/health`).reply(200, { status: 'ok' });
    await expect(makeGateway().gateway.health()).resolves.toBe(true);
    API.get(`${PATH}/health`).reply(503, errors.sandbox_unavailable);
    await expect(makeGateway().gateway.health()).resolves.toBe(false);
  });
});
