// Adapter da Pagsmile (sandbox real): cria e consulta Pix.
// Converte centavos -> reais em texto ('39.90'), calcula a validade com o NOSSO relógio
// e traduz status e erros para o formato interno.
const { createHmac, timingSafeEqual } = require('crypto');
const PaymentGateway = require('./PaymentGateway');
const { createHttpClient, isTimeout } = require('./httpClient');
const { toReaisString, toCents } = require('../domain/money');
const { GatewayError, ValidationError } = require('../errors');

const SUCCESS_CODE = '10000';

// trade_status da Pagsmile -> status interno (lista da documentação de notificações).
const STATUS = {
  PROCESSING: 'pending',
  SUCCESS: 'approved',
  CANCEL: 'cancelled',
  EXPIRED: 'expired',
  REFUSED: 'declined',
  REFUNDED: 'refunded',
};

const MESSAGES = {
  unavailable: 'Pagamento indisponível no momento. Tente o outro método.',
  rejected: 'Não foi possível gerar o Pix.',
  duplicate: 'Este Pix já foi enviado à Pagsmile. Gere um novo Pix.',
  rateLimited: 'Muitas tentativas. Aguarde alguns segundos.',
  timeout: 'Demorou mais que o esperado. Tente gerar o Pix de novo.',
  generic: 'Não foi possível falar com o gateway de pagamento. Tente de novo.',
};

/** 'yyyy-MM-dd HH:mm:ss' em UTC, o mesmo fuso do servidor da Pagsmile (PAG-22, PAG-33). */
function formatTimestamp(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

class PagsmileGateway extends PaymentGateway {
  constructor({
    baseUrl,
    appId,
    securityKey,
    webhookSecret,
    notifyUrl,
    timeoutMs = 10_000,
    clock,
    logger,
    http,
  }) {
    super({ name: 'pagsmile', label: 'Pix via Pagsmile', logger });
    this.appId = appId;
    this.securityKey = securityKey;
    this.webhookSecret = webhookSecret;
    this.notifyUrl = notifyUrl;
    this.clock = clock ?? { now: () => new Date() };
    const basic = Buffer.from(`${appId}:${securityKey}`).toString('base64');
    this.http =
      http ??
      createHttpClient({
        baseURL: baseUrl,
        timeoutMs,
        headers: this.isConfigured() ? { Authorization: `Basic ${basic}` } : {},
      });
  }

  isConfigured() {
    return Boolean(this.appId && this.securityKey);
  }

  mapStatus(gatewayStatus) {
    return this.translateStatus(STATUS, gatewayStatus);
  }

  /** A Pagsmile exige o CPF do pagador. Ele vai ao gateway, mas nunca é gravado no banco (ADR-018). */
  async createPayment({ merchantReference, amountCents, customer }) {
    if (!customer || !/^\d{11}$/.test(String(customer.cpf ?? ''))) {
      throw new ValidationError('Informe um CPF válido para pagar com a Pagsmile.', {
        cpf: 'CPF inválido',
      });
    }
    const now = this.clock.now();
    const data = await this.call('/trade/pay', {
      app_id: this.appId,
      method: 'PIX',
      out_trade_no: merchantReference,
      notify_url: this.notifyUrl,
      timestamp: formatTimestamp(now),
      subject: 'Estante Pix',
      order_amount: toReaisString(amountCents), // 3990 -> '39.90'
      order_currency: 'BRL',
      buyer_id: customer.id,
      customer: { name: customer.name, identify: { type: 'CPF', number: customer.cpf } },
    });

    return {
      gatewayPaymentId: data.trade_no,
      status: this.mapStatus(data.trade_status),
      pixCode: data.qr_code,
      qrUrl: data.qr_code_url,
      expiresAt: this.expiresAt(now, data.expired),
      // Só campos seguros: nada de imagem do QR nem dados do cliente.
      gatewayResponse: {
        code: data.code,
        trade_no: data.trade_no,
        out_trade_no: data.out_trade_no,
        trade_status: data.trade_status,
        expired: data.expired,
      },
    };
  }

  /** Consulta é segura de repetir (não cria nada): uma nova tentativa depois de timeout (PAG-17). */
  async getPayment({ gatewayPaymentId, merchantReference }) {
    const body = { app_id: this.appId, out_trade_no: merchantReference };
    if (gatewayPaymentId) body.trade_no = gatewayPaymentId;
    body.timestamp = formatTimestamp(this.clock.now());

    const data = await this.call('/trade/query', body, { retries: 1 });
    const status =
      data.refuse_detail && data.trade_status !== 'SUCCESS'
        ? 'declined'
        : this.mapStatus(data.trade_status);
    let amountCents;
    try {
      amountCents = toCents(data.order_amount); // vem como número na consulta (PAG-32)
    } catch {
      amountCents = null; // sem valor legível: a aprovação recusa por valor divergente
    }
    return {
      status,
      amountCents,
      currency: data.order_currency ?? 'BRL',
      gatewayStatus: data.trade_status,
    };
  }

  /**
   * Confere o cabeçalho Pagsmile-Signature: "t=<unix>,v2=<HMAC-SHA256 hex>" (PAG-07).
   * Pela documentação, o HMAC é calculado sobre o CORPO BRUTO, sem re-serializar (PAG-08),
   * com a SecretKey do painel. Comparação em tempo constante (PAG-09).
   */
  verifyWebhook(rawBody, headers) {
    if (!this.webhookSecret || !Buffer.isBuffer(rawBody)) return false;
    const header = headers['pagsmile-signature'];
    if (typeof header !== 'string') return false;
    const parts = Object.fromEntries(
      header.split(',').map((part) =>
        part
          .trim()
          .split('=')
          .map((text) => text.trim()),
      ),
    );
    if (!/^[a-f0-9]{64}$/i.test(parts.v2 ?? '')) return false;
    const expected = createHmac('sha256', this.webhookSecret).update(rawBody).digest();
    return timingSafeEqual(expected, Buffer.from(parts.v2, 'hex'));
  }

  /** Lê a notificação (depois de verificada). Devolve null se não for um JSON utilizável. */
  parseNotification(rawBody) {
    let body;
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return null;
    }
    if (!body || !body.trade_no || !body.out_trade_no || !body.trade_status) return null;
    const seconds = Number(body.timestamp);
    // Valor ilegível vira null: a aprovação recusa por valor divergente (PAG-35).
    let amountCents;
    try {
      amountCents = toCents(body.amount);
    } catch {
      amountCents = null;
    }
    return {
      gatewayPaymentId: String(body.trade_no),
      merchantReference: String(body.out_trade_no),
      gatewayStatus: String(body.trade_status),
      status: this.mapStatus(String(body.trade_status)),
      amountCents,
      currency: body.currency,
      sentAt: Number.isFinite(seconds) ? new Date(seconds * 1000) : null,
    };
  }

  /** Validade com o relógio da app: agora + "expired" segundos (PAG-31). */
  expiresAt(now, expired) {
    const seconds = Number(expired);
    if (!Number.isFinite(seconds) || seconds <= 0) {
      this.logger.warn({ gateway: this.name, expired }, 'Pagsmile não informou a validade do Pix');
      return null;
    }
    return new Date(now.getTime() + seconds * 1000);
  }

  async call(url, body, { retries = 0 } = {}) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        const response = await this.http.post(url, body);
        return this.ensureSuccess(response.data);
      } catch (err) {
        if (err instanceof GatewayError) throw err;
        const noAnswer = isTimeout(err) || !err.response;
        if (noAnswer && attempt < retries) continue;
        throw this.toGatewayError(err);
      }
    }
  }

  /** A Pagsmile pode responder HTTP 200 com erro de negócio no corpo: só code 10000 é sucesso. */
  ensureSuccess(data) {
    if (String(data?.code) === SUCCESS_CODE) return data;
    throw this.businessError(data);
  }

  businessError(data) {
    const detail = {
      gateway: this.name,
      code: data?.code,
      subCode: data?.sub_code,
      msg: data?.msg,
    };
    if (data?.sub_code === 'duplicate-out_trade_no') {
      this.logger.warn(detail, 'out_trade_no repetido na Pagsmile');
      return new GatewayError(MESSAGES.duplicate, {
        gateway: this.name,
        status: 409,
        code: 'duplicate_reference',
      });
    }
    // Resposta real do sandbox: credencial errada vem como HTTP 200 + 40002 invalid-signature.
    // É problema de configuração, não do pedido: o cliente deve tentar o outro gateway.
    if (data?.sub_code === 'invalid-signature') {
      this.logger.error(
        detail,
        'Pagsmile recusou a credencial: confira PAGSMILE_APP_ID e PAGSMILE_SECURITY_KEY',
      );
      return new GatewayError(MESSAGES.unavailable, {
        gateway: this.name,
        status: 503,
        code: 'gateway_unavailable',
      });
    }
    this.logger.error(detail, 'Pagsmile recusou a requisição');
    return new GatewayError(MESSAGES.rejected, {
      gateway: this.name,
      status: 502,
      code: 'gateway_rejected',
    });
  }

  toGatewayError(err) {
    const base = { gateway: this.name, cause: err };
    if (isTimeout(err)) {
      this.logger.warn({ gateway: this.name }, 'timeout ao chamar a Pagsmile');
      return new GatewayError(MESSAGES.timeout, { ...base, status: 503, code: 'gateway_timeout' });
    }
    if (!err.response) {
      this.logger.error({ gateway: this.name, code: err.code }, 'Pagsmile inacessível');
      return new GatewayError(MESSAGES.unavailable, {
        ...base,
        status: 503,
        code: 'gateway_unavailable',
      });
    }
    const httpStatus = err.response.status;
    if (httpStatus === 401 || httpStatus === 403) {
      this.logger.error(
        { gateway: this.name, httpStatus },
        'Pagsmile recusou a credencial: confira PAGSMILE_APP_ID e PAGSMILE_SECURITY_KEY',
      );
      return new GatewayError(MESSAGES.unavailable, {
        ...base,
        status: 503,
        code: 'gateway_unavailable',
      });
    }
    if (httpStatus === 429) {
      return new GatewayError(MESSAGES.rateLimited, {
        ...base,
        status: 503,
        code: 'gateway_rate_limited',
      });
    }
    if (err.response.data?.code) return this.businessError(err.response.data); // ex.: 400 com 40002
    this.logger.error({ gateway: this.name, httpStatus }, 'erro inesperado da Pagsmile');
    return new GatewayError(MESSAGES.generic, { ...base, status: 502, code: 'gateway_error' });
  }
}

module.exports = PagsmileGateway;
module.exports.formatTimestamp = formatTimestamp;
