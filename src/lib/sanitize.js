// Remove dados pessoais de uma resposta de gateway antes de gravar em payments.gateway_response
// (PAG-30, ADR-018). Os adapters já escolhem só campos seguros; esta é a segunda barreira.

// "identif" cobre identify e identification (nome real no /trade/query da Pagsmile);
// "username" é o nome do pagador na mesma resposta.
const SENSITIVE_KEY =
  /cpf|cnpj|document|identif|email|phone|bank|account|agency|pix_key|card|username|full_?name/i;

function sanitizeGatewayResponse(value) {
  if (Array.isArray(value)) return value.map(sanitizeGatewayResponse);
  if (value === null || typeof value !== 'object') return value;
  const clean = {};
  for (const [key, item] of Object.entries(value)) {
    clean[key] = SENSITIVE_KEY.test(key) ? '[removido]' : sanitizeGatewayResponse(item);
  }
  return clean;
}

module.exports = { sanitizeGatewayResponse };
