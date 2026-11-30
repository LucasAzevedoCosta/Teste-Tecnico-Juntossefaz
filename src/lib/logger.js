// Logger estruturado (JSON) com campos sensíveis mascarados (PAG-18).
const pino = require('pino');

// Caminhos que nunca podem aparecer no log. "*" vale para um nível de objeto.
const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'headers.authorization',
  'headers.cookie',
  'password',
  'cpf',
  'token',
  'security_key',
  'securityKey',
  '*.password',
  '*.cpf',
  '*.token',
  '*.security_key',
  '*.securityKey',
  '*.authorization',
  '*.identify.number',
];

function prettyTransportAvailable() {
  try {
    require.resolve('pino-pretty'); // só existe na imagem de desenvolvimento
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {{ level?: string, pretty?: boolean, destination?: import('stream').Writable }} options
 */
function createLogger({ level = 'info', pretty = false, destination } = {}) {
  const options = {
    level,
    redact: { paths: REDACT_PATHS, censor: '[mascarado]' },
  };
  if (destination) return pino(options, destination);
  if (pretty && prettyTransportAvailable()) {
    options.transport = { target: 'pino-pretty', options: { translateTime: 'SYS:HH:MM:ss' } };
  }
  return pino(options);
}

module.exports = { createLogger };
