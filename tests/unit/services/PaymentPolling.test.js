// Consulta periódica da Pagsmile (REQ-20): o navegador pergunta a cada 3 s, mas o gateway
// só é consultado no máximo a cada 15 s por pagamento (ARQ-20).
const PaymentService = require('../../../src/services/PaymentService');
const { GatewayError } = require('../../../src/errors');

function setup({
  status = 'pending',
  expiresAt = null,
  gatewayResult = { status: 'pending', amountCents: 790, gatewayStatus: 'PROCESSING' },
} = {}) {
  let now = new Date('2026-12-01T12:00:00Z');
  const clock = { now: () => new Date(now) };
  const advance = (ms) => {
    now = new Date(now.getTime() + ms);
  };
  const payment = {
    id: 'pay-1',
    gateway: 'pagsmile',
    gatewayPaymentId: 'T1',
    merchantReference: 'estante-1',
    status,
    expiresAt,
    amountCents: 790,
    currency: 'BRL',
  };
  const payments = { findForOwner: jest.fn(async () => ({ ...payment })) };
  const gateway = { getPayment: jest.fn(async () => gatewayResult) };
  const gateways = { get: jest.fn(() => gateway) };
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const service = new PaymentService({ payments, gateways, logger, clock });
  service.applyResult = jest.fn(async () => ({ changed: true }));
  return { service, gateway, advance, payment };
}

describe('consulta periódica da Pagsmile (REQ-20, ARQ-20)', () => {
  test('10 consultas de status em 15 s geram no máximo 1 chamada ao gateway', async () => {
    const { service, gateway, advance } = setup();
    for (let i = 0; i < 10; i += 1) {
      await service.refreshStatus('user-1', 'pay-1');
      advance(1400); // 10 x 1,4 s = 14 s
    }
    expect(gateway.getPayment).toHaveBeenCalledTimes(1);
  });

  test('depois de 15 s consulta de novo', async () => {
    const { service, gateway, advance } = setup();
    await service.refreshStatus('user-1', 'pay-1');
    advance(15_000);
    await service.refreshStatus('user-1', 'pay-1');
    expect(gateway.getPayment).toHaveBeenCalledTimes(2);
  });

  test('SUCCESS na consulta aprova pelo applyResult, com valor e evento do gateway (PAG-34)', async () => {
    const { service } = setup({
      gatewayResult: { status: 'approved', amountCents: 790, gatewayStatus: 'SUCCESS' },
    });
    await service.refreshStatus('user-1', 'pay-1');
    expect(service.applyResult).toHaveBeenCalledWith('pay-1', {
      status: 'approved',
      amountCents: 790,
      currency: 'BRL',
      source: 'polling',
      gatewayStatus: 'SUCCESS',
      eventKey: 'pagsmile:T1:SUCCESS',
    });
  });

  test('pagamento que já saiu de pending não consulta o gateway', async () => {
    const { service, gateway } = setup({ status: 'approved' });
    await service.refreshStatus('user-1', 'pay-1');
    expect(gateway.getPayment).not.toHaveBeenCalled();
  });

  test('Pix vencido: antes de expirar, pergunta ao gateway; se ainda pendente, expira', async () => {
    const { service, gateway } = setup({ expiresAt: new Date('2026-12-01T11:00:00Z') });
    await service.refreshStatus('user-1', 'pay-1');
    expect(gateway.getPayment).toHaveBeenCalledTimes(1);
    expect(service.applyResult).toHaveBeenCalledWith(
      'pay-1',
      expect.objectContaining({ status: 'expired' }),
    );
  });

  test('Pix vencido que foi pago no fim do prazo é aprovado, não expirado', async () => {
    const { service } = setup({
      expiresAt: new Date('2026-12-01T11:00:00Z'),
      gatewayResult: {
        status: 'approved',
        amountCents: 790,
        currency: 'BRL',
        gatewayStatus: 'SUCCESS',
      },
    });
    await service.refreshStatus('user-1', 'pay-1');
    expect(service.applyResult).toHaveBeenCalledTimes(1);
    expect(service.applyResult).toHaveBeenCalledWith(
      'pay-1',
      expect.objectContaining({ status: 'approved' }),
    );
  });

  test('gateway sem estado (Juntos Se Faz devolve null): expira sem esperar', async () => {
    const { service } = setup({ expiresAt: new Date('2026-12-01T11:00:00Z'), gatewayResult: null });
    await service.refreshStatus('user-1', 'pay-1');
    expect(service.applyResult).toHaveBeenCalledWith(
      'pay-1',
      expect.objectContaining({ status: 'expired' }),
    );
  });

  test('usa a moeda devolvida pelo gateway na conferência', async () => {
    const { service } = setup({
      gatewayResult: {
        status: 'approved',
        amountCents: 790,
        currency: 'USD',
        gatewayStatus: 'SUCCESS',
      },
    });
    await service.refreshStatus('user-1', 'pay-1');
    expect(service.applyResult).toHaveBeenCalledWith(
      'pay-1',
      expect.objectContaining({ currency: 'USD' }),
    );
  });

  test('falha do gateway na consulta não quebra a página: o status do banco continua valendo', async () => {
    const { service, gateway } = setup();
    gateway.getPayment.mockRejectedValue(new GatewayError('fora do ar', { status: 503 }));
    await expect(service.refreshStatus('user-1', 'pay-1')).resolves.toMatchObject({
      status: 'pending',
    });
  });
});
