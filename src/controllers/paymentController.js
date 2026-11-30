// Página do Pix e API de status (polling). Só leitura: nada aqui muda o status (PAG-13).
const { z } = require('zod');
const { NotFoundError } = require('../errors');
const { qrDataUrl } = require('../lib/qrcode');

const paymentId = z.uuid();

function readPaymentId(req) {
  const parsed = paymentId.safeParse(req.params.id);
  if (!parsed.success) throw new NotFoundError('Pagamento não encontrado.');
  return parsed.data;
}

/** QR do Pix: a Pagsmile já manda a imagem; para o Juntos Se Faz geramos a partir do pix_code. */
async function qrFor(payment) {
  if (!payment.pixCode) return null;
  if (payment.qrUrl) return payment.qrUrl;
  return qrDataUrl(payment.pixCode);
}

function paymentController({ payments, gateways, config }) {
  return {
    async page(req, res) {
      const payment = await payments.refreshStatus(req.session.user.id, readPaymentId(req));
      res.set('Cache-Control', 'no-store');
      res.render('pages/pagamento', {
        title: 'Pagamento Pix',
        payment,
        qrSrc: payment.status === 'pending' ? await qrFor(payment) : null,
        gatewayLabel:
          gateways.available().find((g) => g.id === payment.gateway)?.label ?? payment.gateway,
        canSimulate:
          config.paymentSimulationEnabled &&
          payment.gateway === 'juntossefaz' &&
          payment.status === 'pending' &&
          Boolean(payment.gatewayPaymentId),
        options: gateways.available(),
      });
    },

    async status(req, res) {
      const payment = await payments.refreshStatus(req.session.user.id, readPaymentId(req));
      res.set('Cache-Control', 'no-store');
      res.json({
        id: payment.id,
        status: payment.status,
        orderStatus: payment.orderStatus,
        gateway: payment.gateway,
        expiresAt: payment.expiresAt,
      });
    },
  };
}

module.exports = { paymentController, readPaymentId };
