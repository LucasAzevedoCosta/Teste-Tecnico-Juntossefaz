// Verificação da assinatura e leitura da notificação IPN da Pagsmile (sem rede).
const PagsmileGateway = require('../../../src/gateways/PagsmileGateway');
const {
  WEBHOOK_SECRET,
  sign,
  notificationBody,
  signatureHeader,
} = require('../../helpers/pagsmileWebhook');

const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
const gateway = new PagsmileGateway({
  baseUrl: 'https://pagsmile.test',
  appId: 'app-teste',
  securityKey: 'chave-teste',
  webhookSecret: WEBHOOK_SECRET,
  logger,
});

// Corpo bruto com espaços e ordem de campos "estranhos", como pode chegar da Pagsmile.
const raw = Buffer.from(
  '{"trade_status": "SUCCESS",  "out_trade_no":"estante-x","trade_no":"T1","amount":"7.90","currency":"BRL","timestamp":"1796000000"}',
);

describe('verifyWebhook (PAG-07, PAG-08, PAG-09)', () => {
  test('assinatura correta do corpo bruto é aceita', () => {
    expect(gateway.verifyWebhook(raw, { 'pagsmile-signature': signatureHeader(raw) })).toBe(true);
  });

  test('aceita o cabeçalho com espaço depois da vírgula (exemplo da documentação)', () => {
    const header = signatureHeader(raw, { space: true });
    expect(gateway.verifyWebhook(raw, { 'pagsmile-signature': header })).toBe(true);
  });

  test('o mesmo JSON re-serializado NÃO confere: a assinatura vale só para o corpo original', () => {
    const reserialized = Buffer.from(JSON.stringify(JSON.parse(raw.toString())));
    expect(
      gateway.verifyWebhook(reserialized, { 'pagsmile-signature': signatureHeader(raw) }),
    ).toBe(false);
  });

  test('corpo alterado, chave errada ou cabeçalho ausente são recusados', () => {
    const altered = Buffer.from(raw.toString().replace('7.90', '0.01'));
    expect(gateway.verifyWebhook(altered, { 'pagsmile-signature': signatureHeader(raw) })).toBe(
      false,
    );
    expect(
      gateway.verifyWebhook(raw, {
        'pagsmile-signature': signatureHeader(raw, { secret: 'outra' }),
      }),
    ).toBe(false);
    expect(gateway.verifyWebhook(raw, {})).toBe(false);
    expect(gateway.verifyWebhook(raw, { 'pagsmile-signature': 'lixo' })).toBe(false);
  });

  test('assinatura de tamanho diferente é recusada sem lançar exceção (timingSafeEqual)', () => {
    const header = `t=1,v2=${sign(raw).slice(0, 10)}`;
    expect(() => gateway.verifyWebhook(raw, { 'pagsmile-signature': header })).not.toThrow();
    expect(gateway.verifyWebhook(raw, { 'pagsmile-signature': header })).toBe(false);
  });

  test('sem PAGSMILE_WEBHOOK_SECRET configurado, nada é aceito', () => {
    const semChave = new PagsmileGateway({ appId: 'a', securityKey: 'b', logger });
    expect(semChave.verifyWebhook(raw, { 'pagsmile-signature': signatureHeader(raw) })).toBe(false);
  });
});

describe('parseNotification', () => {
  test('traduz para o formato interno, com valor em centavos e horário do corpo', () => {
    const body = notificationBody({
      tradeNo: 'T1',
      outTradeNo: 'estante-x',
      amount: '12.01',
      timestamp: 1796000000,
    });
    expect(gateway.parseNotification(Buffer.from(JSON.stringify(body)))).toEqual({
      gatewayPaymentId: 'T1',
      merchantReference: 'estante-x',
      gatewayStatus: 'SUCCESS',
      status: 'approved',
      amountCents: 1201,
      currency: 'BRL',
      sentAt: new Date(1796000000 * 1000),
    });
  });

  test.each([
    ['SUCCESS', 'approved'],
    ['CANCEL', 'cancelled'],
    ['EXPIRED', 'expired'],
    ['REFUSED', 'declined'],
    ['REFUNDED', 'refunded'],
    ['PROCESSING', 'pending'],
  ])('trade_status %s vira %s', (gatewayStatus, status) => {
    const body = notificationBody({ tradeNo: 'T', outTradeNo: 'e', status: gatewayStatus });
    expect(gateway.parseNotification(Buffer.from(JSON.stringify(body))).status).toBe(status);
  });

  test('JSON inválido ou sem campos obrigatórios devolve null', () => {
    expect(gateway.parseNotification(Buffer.from('{quebrado'))).toBeNull();
    expect(gateway.parseNotification(Buffer.from('{"trade_status":"SUCCESS"}'))).toBeNull();
  });
});
