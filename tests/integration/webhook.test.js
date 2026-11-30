const fs = require('fs');
const nock = require('nock');
const request = require('supertest');
const { buildGatewayTestApp, blockNetwork } = require('../helpers/gatewayApp');
const { resetAndSeed } = require('../helpers/fixtures');
const { buy } = require('../helpers/purchase');
const { notificationBody, signatureHeader } = require('../helpers/pagsmileWebhook');
const { PRODUCTS } = require('../../db/seeds/data');

const { app, container } = buildGatewayTestApp();
const pool = container.pool;
let storageDir;
const [pix] = PRODUCTS.filter((p) => p.active);
const URL = '/api/webhooks/pagsmile';

beforeAll(async () => {
  blockNetwork();
  storageDir = await resetAndSeed(pool);
});
afterEach(() => nock.cleanAll());
afterAll(async () => {
  nock.enableNetConnect();
  fs.rmSync(storageDir, { recursive: true, force: true });
  await container.close();
});

/** Compra pela Pagsmile e devolve o que o webhook precisa citar. */
async function pagsmilePayment() {
  const { paymentId, gatewayPaymentId } = await buy(app, pool, [pix], { gateway: 'pagsmile' });
  const { rows } = await pool.query('SELECT merchant_reference FROM payments WHERE id = $1', [
    paymentId,
  ]);
  return { paymentId, tradeNo: gatewayPaymentId, outTradeNo: rows[0].merchant_reference };
}

/** Envia o corpo EXATAMENTE como texto (sem o supertest re-serializar). */
function send(raw, header) {
  const req = request(app).post(URL).set('Content-Type', 'application/json');
  if (header) req.set('Pagsmile-Signature', header);
  return req.send(raw);
}

const state = async (paymentId) =>
  (
    await pool.query(
      `SELECT p.status, o.status AS order_status,
              (SELECT count(*)::int FROM payment_events e WHERE e.payment_id = p.id) AS events
       FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.id = $1`,
      [paymentId],
    )
  ).rows[0];

describe('webhook da Pagsmile (REQ-19)', () => {
  test('SUCCESS assinado: 200 "success", pagamento aprovado e pedido pago (PAG-12)', async () => {
    const p = await pagsmilePayment();
    const raw = JSON.stringify(notificationBody({ tradeNo: p.tradeNo, outTradeNo: p.outTradeNo }));
    const res = await send(raw, signatureHeader(raw));
    expect(res.status).toBe(200);
    expect(res.text).toBe('success');
    expect(await state(p.paymentId)).toEqual({
      status: 'approved',
      order_status: 'paid',
      events: 1,
    });
  });

  test('corpo com espaços e ordem própria: a assinatura vale sobre os bytes originais (PAG-08)', async () => {
    const p = await pagsmilePayment();
    const raw = `{ "trade_status" : "SUCCESS", "trade_no":"${p.tradeNo}",  "out_trade_no": "${p.outTradeNo}", "amount":"7.90", "currency":"BRL", "timestamp":"${Math.floor(Date.now() / 1000)}" }`;
    const res = await send(raw, signatureHeader(raw));
    expect(res.status).toBe(200);
    expect((await state(p.paymentId)).status).toBe('approved');
  });

  test('a mesma notificação três vezes muda o pedido uma vez só (PAG-11)', async () => {
    const p = await pagsmilePayment();
    const raw = JSON.stringify(notificationBody({ tradeNo: p.tradeNo, outTradeNo: p.outTradeNo }));
    for (let i = 0; i < 3; i += 1) {
      const res = await send(raw, signatureHeader(raw));
      expect(res.text).toBe('success');
    }
    expect((await state(p.paymentId)).events).toBe(1);
  });

  test('assinatura inválida ou ausente: 401 e nada muda (PAG-07)', async () => {
    const p = await pagsmilePayment();
    const raw = JSON.stringify(notificationBody({ tradeNo: p.tradeNo, outTradeNo: p.outTradeNo }));
    expect((await send(raw, signatureHeader(raw, { secret: 'chave-errada' }))).status).toBe(401);
    expect((await send(raw)).status).toBe(401);
    expect((await state(p.paymentId)).status).toBe('pending');
  });

  test('notificação de 1 hora atrás, mesmo bem assinada, é recusada (PAG-10)', async () => {
    const p = await pagsmilePayment();
    const old = Math.floor(Date.now() / 1000) - 3600;
    const raw = JSON.stringify(
      notificationBody({ tradeNo: p.tradeNo, outTradeNo: p.outTradeNo, timestamp: old }),
    );
    const res = await send(raw, signatureHeader(raw, { t: old }));
    expect(res.status).toBe(401);
    expect((await state(p.paymentId)).status).toBe('pending');
  });

  test('valor diferente do pedido: responde 200, mas não aprova (PAG-35)', async () => {
    const p = await pagsmilePayment();
    const raw = JSON.stringify(
      notificationBody({ tradeNo: p.tradeNo, outTradeNo: p.outTradeNo, amount: '0.10' }),
    );
    const res = await send(raw, signatureHeader(raw));
    expect(res.text).toBe('success');
    expect((await state(p.paymentId)).status).toBe('pending');
  });

  test('REFUSED vira declined; o pedido continua aberto', async () => {
    const p = await pagsmilePayment();
    const raw = JSON.stringify(
      notificationBody({ tradeNo: p.tradeNo, outTradeNo: p.outTradeNo, status: 'REFUSED' }),
    );
    await send(raw, signatureHeader(raw));
    expect(await state(p.paymentId)).toMatchObject({ status: 'declined', order_status: 'pending' });
  });

  test('pedido desconhecido: 200 "success" para a Pagsmile não reenviar, sem mudar nada', async () => {
    const raw = JSON.stringify(
      notificationBody({ tradeNo: 'X', outTradeNo: 'estante-nao-existe' }),
    );
    const res = await send(raw, signatureHeader(raw));
    expect(res.status).toBe(200);
    expect(res.text).toBe('success');
  });

  test('trade_no diferente do gravado para o pedido é ignorado', async () => {
    const p = await pagsmilePayment();
    const raw = JSON.stringify(notificationBody({ tradeNo: 'OUTRO', outTradeNo: p.outTradeNo }));
    await send(raw, signatureHeader(raw));
    expect((await state(p.paymentId)).status).toBe('pending');
  });

  test('não exige CSRF nem sessão, e não cria cookie de sessão (ARQ-05)', async () => {
    const raw = JSON.stringify(notificationBody({ tradeNo: 'X', outTradeNo: 'estante-y' }));
    const res = await send(raw, signatureHeader(raw));
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});
