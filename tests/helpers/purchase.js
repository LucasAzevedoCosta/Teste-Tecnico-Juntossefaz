// Compra completa pelo app (cadastro -> carrinho -> checkout), com o gateway interceptado pelo nock.
const nock = require('nock');
const { getCsrf } = require('./csrf');
const { signUp } = require('./auth');
const { userIdByEmail } = require('./fixtures');
const { JSF_ORIGIN, JSF_PATH, PAGSMILE_ORIGIN } = require('./gatewayApp');
const jsfCreated = require('../fixtures/juntossefaz/create-payment-201.json');
const tradePay = require('../fixtures/pagsmile/trade-pay-200.json');

let counter = 0;

/** Faz o checkout e devolve { agent, userId, paymentId, gatewayPaymentId }. */
async function buy(app, pool, products, { gateway = 'juntossefaz', agent: existing } = {}) {
  counter += 1;
  const gatewayPaymentId =
    gateway === 'juntossefaz' ? `payments_compra_${counter}` : `2026113000000${counter}`;
  if (gateway === 'juntossefaz') {
    nock(JSF_ORIGIN)
      .post(`${JSF_PATH}/payments`)
      .reply(201, { ...jsfCreated, id: gatewayPaymentId, pix_code: `PIX_COMPRA_${counter}` });
  } else {
    nock(PAGSMILE_ORIGIN)
      .post('/trade/pay')
      .reply(200, { ...tradePay, trade_no: gatewayPaymentId });
  }

  let agent = existing;
  let userId;
  if (!agent) {
    const signed = await signUp(app);
    agent = signed.agent;
    userId = await userIdByEmail(pool, signed.email);
  }
  for (const product of products) {
    const csrf = await getCsrf(agent);
    await agent
      .post(`/carrinho/${product.id}`)
      .set('Accept', 'application/json')
      .set('X-CSRF-Token', csrf);
  }
  const csrf = await getCsrf(agent, '/checkout');
  const res = await agent
    .post('/checkout')
    .set('Accept', 'application/json')
    .send({
      _csrf: csrf,
      name: 'Test User Name',
      email: 'cliente@estante.dev',
      gateway,
      cpf: gateway === 'pagsmile' ? '11032341882' : undefined,
    });
  if (res.status !== 201) throw new Error(`checkout falhou: ${res.status} ${res.text}`);
  return { agent, userId, paymentId: res.body.paymentId, gatewayPaymentId };
}

module.exports = { buy };
