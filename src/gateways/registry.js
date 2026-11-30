// Registro dos gateways: o checkout escolhe um pelo nome e mostra os disponíveis.
// Um gateway sem credencial aparece desabilitado em vez de derrubar o app (PAG-25).
// Para somar um terceiro gateway: um novo adapter e uma linha em buildGatewayRegistry.
const JuntosSeFazGateway = require('./JuntosSeFazGateway');
const PagsmileGateway = require('./PagsmileGateway');
const { AppError, GatewayError } = require('../errors');

function createGatewayRegistry(gateways) {
  const byName = new Map(gateways.map((gateway) => [gateway.name, gateway]));

  return {
    /** Gateway pronto para uso, ou erro amigável (400 inexistente, 503 sem credencial). */
    get(name) {
      const gateway = byName.get(name); // Map: '__proto__' e 'constructor' não existem aqui
      if (!gateway) throw new AppError(400, 'invalid_gateway', 'Gateway inválido.');
      if (!gateway.isConfigured()) {
        throw new GatewayError(`${gateway.label} indisponível no momento.`, {
          status: 503,
          code: 'gateway_not_configured',
          gateway: gateway.name,
        });
      }
      return gateway;
    },

    /** Opções do checkout: todos os gateways, com enabled conforme as credenciais. */
    available() {
      return gateways.map((g) => ({ id: g.name, label: g.label, enabled: g.isConfigured() }));
    },
  };
}

/** Monta os adapters a partir da configuração validada (src/config/env.js). */
function buildGatewayRegistry(config, { logger, clock } = {}) {
  return createGatewayRegistry([
    new JuntosSeFazGateway({ baseUrl: config.jsf.baseUrl, token: config.jsf.token, logger }),
    new PagsmileGateway({ ...config.pagsmile, clock, logger }),
  ]);
}

module.exports = { createGatewayRegistry, buildGatewayRegistry };
