// Erros conhecidos da aplicação. O errorHandler transforma cada um em resposta HTTP;
// a mensagem (message) é sempre segura para mostrar ao usuário.

class AppError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    Object.assign(this, extra);
  }
}

class ValidationError extends AppError {
  /** @param {Record<string,string>} fields mensagem por campo */
  constructor(message = 'Confira os campos destacados.', fields = {}) {
    super(422, 'validation_error', message, { fields });
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Entre na sua conta para continuar.') {
    super(401, 'unauthorized', message);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'Você não tem permissão para isso.') {
    super(403, 'forbidden', message);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Não encontrado.') {
    super(404, 'not_found', message);
  }
}

class ConflictError extends AppError {
  constructor(message = 'Esta ação não é permitida no estado atual.', code = 'conflict') {
    super(409, code, message);
  }
}

class GatewayError extends AppError {
  /**
   * @param {string} message mensagem amigável ao cliente
   * @param {{ status?: number, code?: string, gateway?: string, retryAfter?: number, cause?: any }} options
   * Do erro original (axios) guardamos só o código e o status HTTP: ele carrega a requisição
   * inteira, com Authorization e corpo (CPF), que não podem ir para o log (PAG-18).
   */
  constructor(message, { status = 502, code = 'gateway_error', gateway, retryAfter, cause } = {}) {
    super(status, code, message, { gateway, retryAfter });
    this.causeCode = cause?.code;
    this.httpStatus = cause?.response?.status;
  }
}

module.exports = {
  AppError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  GatewayError,
};
