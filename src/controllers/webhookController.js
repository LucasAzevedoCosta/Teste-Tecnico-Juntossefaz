// Webhook (IPN) da Pagsmile. O corpo chega BRUTO (Buffer), porque a assinatura vale para os bytes
// originais (PAG-08). Resposta: 200 "success" (como a Pagsmile pede) ou 401 se não for autêntico.
function webhookController({ payments }) {
  return {
    async pagsmile(req, res) {
      const result = await payments.handleWebhook('pagsmile', req.body, req.headers);
      if (!result.ok) return res.status(401).type('text/plain').send('invalid');
      res.status(200).type('text/plain').send('success');
    },
  };
}

module.exports = { webhookController };
