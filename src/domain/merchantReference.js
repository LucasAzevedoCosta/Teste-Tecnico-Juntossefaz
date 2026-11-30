const { randomUUID } = require('crypto');

// Nosso identificador de cada tentativa de pagamento: vai como "reference" no Juntos Se Faz e como
// "out_trade_no" na Pagsmile. UUID e não número sequencial, porque a credencial pública de sandbox
// da Pagsmile é usada por muita gente e um id previsível colidiria (PAG-36).
function newMerchantReference() {
  return `estante-${randomUUID()}`;
}

module.exports = { newMerchantReference };
