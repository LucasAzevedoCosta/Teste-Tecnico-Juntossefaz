// Pede o Pix ao gateway DEPOIS do COMMIT (ARQ-03) e grava a resposta sanitizada (PAG-30).
// Usado no checkout e no "Gerar novo Pix". Se o gateway falhar, o pagamento fica pending
// sem Pix e o cliente recebe a mensagem para tentar de novo.
const { sanitizeGatewayResponse } = require('../lib/sanitize');
const { GatewayError } = require('../errors');

async function requestPix(
  { gateway, payments, logger },
  { paymentId, merchantReference, amountCents },
  customer,
) {
  try {
    const pix = await gateway.createPayment({ merchantReference, amountCents, customer });
    await payments.attachPix(paymentId, {
      gatewayPaymentId: pix.gatewayPaymentId,
      pixCode: pix.pixCode,
      qrUrl: pix.qrUrl,
      expiresAt: pix.expiresAt,
      gatewayResponse: sanitizeGatewayResponse(pix.gatewayResponse),
    });
    return { paymentId };
  } catch (err) {
    if (!(err instanceof GatewayError)) throw err;
    logger.warn({ paymentId, gateway: gateway.name, code: err.code }, 'Pix não gerado');
    return { paymentId, error: err.message };
  }
}

module.exports = { requestPix };
