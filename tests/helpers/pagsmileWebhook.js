// Monta notificações IPN da Pagsmile assinadas como a documentação descreve:
// Pagsmile-Signature: t=<unix em segundos>,v2=<HMAC-SHA256 hex do corpo bruto com a SecretKey>.
const { createHmac } = require('crypto');

const WEBHOOK_SECRET = 'segredo-webhook-teste';

function sign(rawBody, secret = WEBHOOK_SECRET) {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

/** Corpo no formato do exemplo da documentação (amount e timestamp como texto). */
function notificationBody({ tradeNo, outTradeNo, status = 'SUCCESS', amount = '7.90', timestamp }) {
  return {
    amount,
    out_trade_no: outTradeNo,
    method: 'PIX',
    channel: '',
    trade_status: status,
    trade_no: tradeNo,
    currency: 'BRL',
    out_request_no: '',
    app_id: 'app-teste',
    timestamp: String(timestamp ?? Math.floor(Date.now() / 1000)),
  };
}

function signatureHeader(
  rawBody,
  { t = Math.floor(Date.now() / 1000), secret, space = false } = {},
) {
  return `t=${t},${space ? ' ' : ''}v2=${sign(rawBody, secret)}`;
}

module.exports = { WEBHOOK_SECRET, sign, notificationBody, signatureHeader };
