// Página do Pix e API de status (polling). Só leitura: nada aqui muda o status (PAG-13).
const { z } = require('zod');
const { NotFoundError, AppError } = require('../errors');
const { retrySchema } = require('../validators/checkout');
const { parseOrThrow } = require('../validators');
const { qrDataUrl } = require('../lib/qrcode');

const paymentId = z.uuid();
const simulateBody = z.object({
  outcome: z.enum(['approve', 'decline'], { error: 'Simulação deve ser approve ou decline.' }),
});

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
        // Pix ainda válido: oferece trocar para OUTRO gateway disponível (o mesmo daria 409).
        switchOptions:
          payment.status === 'pending' && payment.pixCode && payment.orderStatus === 'pending'
            ? gateways.available().filter((g) => g.enabled && g.id !== payment.gateway)
            : [],
      });
    },

    /** Só existe com PAYMENT_SIMULATION_ENABLED=true (a rota nem é registrada sem isso). */
    async simulate(req, res) {
      const id = readPaymentId(req);
      const { outcome } = parseOrThrow(simulateBody, req.body);
      const payment = await payments.simulate(req.session.user.id, id, outcome);
      res.set('Cache-Control', 'no-store');
      res.format({
        html: () => res.redirect(`/pagamento/${payment.id}`),
        json: () =>
          res.json({ id: payment.id, status: payment.status, orderStatus: payment.orderStatus }),
      });
    },

    /** "Gerar novo Pix" para o mesmo pedido (REQ-15). */
    async retry(req, res) {
      const id = readPaymentId(req);
      const wantsJson = req.accepts(['html', 'json']) === 'json';
      let result;
      try {
        const data = parseOrThrow(retrySchema, req.body);
        result = await payments.retry(req.session.user.id, id, {
          gateway: data.gateway,
          customer: { name: req.session.user.name, cpf: data.cpf },
        });
      } catch (err) {
        // Sem JavaScript: volta para a página do Pix com o aviso, em vez de uma página de erro.
        if (wantsJson || !(err instanceof AppError) || err.status === 404) throw err;
        const detail = err.fields ? Object.values(err.fields)[0] : err.message;
        req.session.flash = { type: 'error', message: detail };
        return res.redirect(`/pagamento/${id}`);
      }
      if (result.error) req.session.flash = { type: 'error', message: result.error };
      const url = `/pagamento/${result.paymentId}`;
      if (wantsJson) {
        return res.status(201).json({ paymentId: result.paymentId, url, error: result.error });
      }
      res.redirect(url);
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
