// Adapter do gateway Juntos Se Faz (staging simulado, sem estado e sem webhooks).
// Converte centavos -> reais (número) e traduz status e erros para o formato interno.
const PaymentGateway = require('./PaymentGateway');
const { createHttpClient, isTimeout } = require('./httpClient');
const { toReaisNumber } = require('../domain/money');
const { GatewayError, ValidationError } = require('../errors');

const STATUS = {
  pending: 'pending',
  approved: 'approved',
  confirmed: 'approved',
  captured: 'approved',
  declined: 'declined',
  failed: 'declined',
  cancelled: 'cancelled',
  expired: 'expired',
  refunded: 'refunded',
};

const SIMULATIONS = { approve: 'approve', decline: 'decline' };
const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/;

const MESSAGES = {
  unavailable: 'Pagamento indisponível no momento. Tente o outro método.',
  rejected: 'Não foi possível gerar o Pix.',
  rateLimited: 'Muitas tentativas. Aguarde alguns segundos.',
  timeout: 'Demorou mais que o esperado. Tente gerar o Pix de novo.',
  generic: 'Não foi possível falar com o gateway de pagamento. Tente de novo.',
};

class JuntosSeFazGateway extends PaymentGateway {
  constructor({ baseUrl, token, timeoutMs = 10_000, logger, http }) {
    super({ name: 'juntossefaz', label: 'Pix via Juntos Se Faz', logger });
    this.token = token;
    this.http =
      http ??
      createHttpClient({
        baseURL: baseUrl,
        timeoutMs,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
  }

  isConfigured() {
    return Boolean(this.token);
  }

  mapStatus(gatewayStatus) {
    return this.translateStatus(STATUS, gatewayStatus);
  }

  /** Cria o Pix. Não enviamos CPF nem e-mail: o gateway não precisa deles (ADR-018). */
  async createPayment({ merchantReference, amountCents }) {
    const data = await this.request('post', '/payments', {
      amount: toReaisNumber(amountCents), // 3990 -> 39.9
      currency: 'BRL',
      reference: merchantReference,
      method: 'pix',
      description: 'Estante Pix',
    });
    return {
      gatewayPaymentId: data.id,
      status: this.mapStatus(data.status),
      pixCode: data.pix_code,
      qrUrl: null, // o QR é gerado pela app a partir do pix_code
      expiresAt: null, // o gateway não informa validade
      gatewayResponse: {
        id: data.id,
        status: data.status,
        environment: data.environment,
        simulated: data.simulated,
        created_at: data.created_at,
      },
    };
  }

  /** O gateway não guarda estado (o GET só ecoa o id): quem sabe o status é o nosso banco. */
  async getPayment() {
    return null;
  }

  /** Botão "Simular pagamento" (só com PAYMENT_SIMULATION_ENABLED=true, ADR-021). */
  async simulate(gatewayPaymentId, outcome) {
    if (!Object.hasOwn(SIMULATIONS, outcome)) {
      throw new ValidationError('Simulação deve ser approve ou decline.');
    }
    if (!SAFE_ID.test(String(gatewayPaymentId))) {
      throw new ValidationError('Id de pagamento inválido.');
    }
    const data = await this.request(
      'post',
      `/payments/${encodeURIComponent(gatewayPaymentId)}/${SIMULATIONS[outcome]}`,
      {},
    );
    return { status: this.mapStatus(data.status), gatewayStatus: data.status };
  }

  async health() {
    try {
      await this.http.get('/health');
      return true;
    } catch {
      return false;
    }
  }

  async request(method, url, body) {
    try {
      const response = await this.http.request({ method, url, data: body });
      return response.data;
    } catch (err) {
      throw this.toGatewayError(err);
    }
  }

  /** Traduz o erro HTTP em GatewayError com mensagem amigável (PAG-15). */
  toGatewayError(err) {
    const base = { gateway: this.name, cause: err };
    if (isTimeout(err)) {
      this.logger.warn({ gateway: this.name }, 'timeout ao chamar o gateway');
      return new GatewayError(MESSAGES.timeout, { ...base, status: 503, code: 'gateway_timeout' });
    }
    if (!err.response) {
      this.logger.error({ gateway: this.name, code: err.code }, 'gateway inacessível');
      return new GatewayError(MESSAGES.unavailable, {
        ...base,
        status: 503,
        code: 'gateway_unavailable',
      });
    }

    const httpStatus = err.response.status;
    const errorCode = err.response.data?.error;
    if (httpStatus === 401 || httpStatus === 503) {
      this.logger.error(
        { gateway: this.name, httpStatus, errorCode },
        'gateway recusou a credencial ou está sem configuração: confira JSF_API_TOKEN',
      );
      return new GatewayError(MESSAGES.unavailable, {
        ...base,
        status: 503,
        code: 'gateway_unavailable',
      });
    }
    if (httpStatus === 422) {
      this.logger.error(
        { gateway: this.name, errorCode },
        'gateway recusou o valor (não deveria acontecer)',
      );
      return new GatewayError(MESSAGES.rejected, {
        ...base,
        status: 502,
        code: 'gateway_rejected',
      });
    }
    if (httpStatus === 429) {
      const retryAfter = Number(err.response.headers?.['retry-after']) || undefined;
      return new GatewayError(MESSAGES.rateLimited, {
        ...base,
        status: 503,
        code: 'gateway_rate_limited',
        retryAfter,
      });
    }
    this.logger.error({ gateway: this.name, httpStatus, errorCode }, 'erro inesperado do gateway');
    return new GatewayError(MESSAGES.generic, { ...base, status: 502, code: 'gateway_error' });
  }
}

module.exports = JuntosSeFazGateway;
