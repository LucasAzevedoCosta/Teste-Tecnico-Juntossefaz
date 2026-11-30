// Cliente HTTP dos gateways: axios com timeout obrigatório (PAG-16) e sem repetição automática.
// Repetir um POST de criação às cegas poderia gerar cobrança dupla (PAG-17).
const axios = require('axios');

function createHttpClient({ baseURL, headers = {}, timeoutMs = 10_000 }) {
  return axios.create({
    baseURL,
    timeout: timeoutMs,
    maxRedirects: 0,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
  });
}

/** Timeout ou falha de rede (o gateway nem respondeu). */
function isTimeout(err) {
  return err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT';
}

module.exports = { createHttpClient, isTimeout };
