// Captura respostas REAIS dos sandboxes para servirem de fixtures nos testes (ARQ-14).
// Roda dentro do Docker com as credenciais do .env, que nunca são impressas nem gravadas:
//   docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm app node scripts/capturarFixtures.js
// Antes de gravar: CPF, e-mail, nome, app_id e dados do pagador são mascarados, e a imagem do
// QR em base64 é encurtada. Só sandbox/staging; nenhum dinheiro real.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const axios = require('axios');
const { sanitizeGatewayResponse } = require('../src/lib/sanitize');

const FIXTURES = path.join(__dirname, '..', 'tests', 'fixtures');
const today = new Date().toISOString().slice(0, 10);
const CPF_TESTE = '11032341882'; // CPF de teste da documentação da Pagsmile

const env = process.env;
const jsfUrl = env.JSF_API_URL || 'https://www.juntosefaz.com.br/gateway/api/v1';
const pagsmileUrl = env.PAGSMILE_API_URL || 'https://gateway-test.pagsmile.com';

/** Mascara dados pessoais e identificadores de conta, inclusive dentro de textos. */
function mask(value) {
  const clean = sanitizeGatewayResponse(value);
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const out = {};
      for (const [k, item] of Object.entries(v)) {
        if (/^(app_id|name|buyer_id|user|payer)$/i.test(k)) out[k] = '[mascarado]';
        else if (k === 'qr_code_img' && typeof item === 'string')
          out[k] = `${item.slice(0, 40)}...[encurtado]`;
        else out[k] = walk(item);
      }
      return out;
    }
    if (typeof v === 'string') {
      return v
        .replaceAll(CPF_TESTE, '[cpf]')
        .replaceAll(env.PAGSMILE_APP_ID || '\u0000', '[app_id]');
    }
    return v;
  };
  return walk(clean);
}

function save(gateway, file, origem, httpStatus, body) {
  const data = { _origem: origem, _http_status: httpStatus, ...mask(body) };
  fs.writeFileSync(path.join(FIXTURES, gateway, file), `${JSON.stringify(data, null, 2)}\n`);
  console.log(`  ${gateway}/${file}: HTTP ${httpStatus}`);
}

async function call(config) {
  try {
    const res = await axios({ timeout: 15000, validateStatus: () => true, ...config });
    return { status: res.status, body: res.data };
  } catch (err) {
    return { status: 0, body: { erro_de_rede: err.code } };
  }
}

const utcTimestamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

async function juntosSeFaz() {
  if (!env.JSF_API_TOKEN) return console.log('Juntos Se Faz: JSF_API_TOKEN vazio, pulando');
  console.log('Juntos Se Faz (staging):');
  const auth = { Authorization: `Bearer ${env.JSF_API_TOKEN}`, 'Content-Type': 'application/json' };
  const origem = `Resposta real do staging do Juntos Se Faz capturada em ${today} por scripts/capturarFixtures.js.`;
  const reference = `estante-${randomUUID()}`;

  const created = await call({
    method: 'post',
    url: `${jsfUrl}/payments`,
    headers: auth,
    data: { amount: 7.9, currency: 'BRL', reference, method: 'pix', description: 'Estante Pix' },
  });
  save(
    'juntossefaz',
    'create-payment-201.json',
    `${origem} POST /payments`,
    created.status,
    created.body,
  );

  const id = created.body?.id;
  const approve = await call({
    method: 'post',
    url: `${jsfUrl}/payments/${id}/approve`,
    headers: auth,
    data: {},
  });
  save(
    'juntossefaz',
    'approve-200.json',
    `${origem} POST /payments/:id/approve`,
    approve.status,
    approve.body,
  );
  const decline = await call({
    method: 'post',
    url: `${jsfUrl}/payments/${id}/decline`,
    headers: auth,
    data: {},
  });
  save(
    'juntossefaz',
    'decline-200.json',
    `${origem} POST /payments/:id/decline`,
    decline.status,
    decline.body,
  );
  const health = await call({ method: 'get', url: `${jsfUrl}/health`, headers: auth });
  save('juntossefaz', 'health-200.json', `${origem} GET /health`, health.status, health.body);

  const noToken = await call({ method: 'post', url: `${jsfUrl}/payments`, data: { amount: 7.9 } });
  const badAmount = await call({
    method: 'post',
    url: `${jsfUrl}/payments`,
    headers: auth,
    data: { amount: -1 },
  });
  const notFound = await call({
    method: 'get',
    url: `${jsfUrl}/rota-que-nao-existe`,
    headers: auth,
  });
  save(
    'juntossefaz',
    'errors.json',
    `${origem} 401 sem token, 422 com amount -1 e 404 em rota inexistente. 429 e 503 não são provocados (seguem o formato da documentação, em errors-doc.json).`,
    'varios',
    {
      invalid_token: { http_status: noToken.status, body: noToken.body },
      invalid_amount: { http_status: badAmount.status, body: badAmount.body },
      endpoint_not_found: { http_status: notFound.status, body: notFound.body },
    },
  );
}

async function pagsmile() {
  if (!env.PAGSMILE_APP_ID || !env.PAGSMILE_SECURITY_KEY) {
    return console.log('Pagsmile: credenciais vazias, pulando');
  }
  console.log('Pagsmile (sandbox):');
  const basic = Buffer.from(`${env.PAGSMILE_APP_ID}:${env.PAGSMILE_SECURITY_KEY}`).toString(
    'base64',
  );
  const headers = { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' };
  const origem = `Resposta real do sandbox da Pagsmile capturada em ${today} por scripts/capturarFixtures.js (credencial de sandbox; dados pessoais e app_id mascarados; imagem do QR encurtada).`;
  const outTradeNo = `estante-${randomUUID()}`;
  const payBody = () => ({
    app_id: env.PAGSMILE_APP_ID,
    method: 'PIX',
    out_trade_no: outTradeNo,
    notify_url: `${(env.APP_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '')}/api/webhooks/pagsmile`,
    timestamp: utcTimestamp(),
    subject: 'Estante Pix',
    order_amount: '1.00',
    order_currency: 'BRL',
    buyer_id: 'fixture',
    customer: { name: 'Test User Name', identify: { type: 'CPF', number: CPF_TESTE } },
  });

  const pay = await call({
    method: 'post',
    url: `${pagsmileUrl}/trade/pay`,
    headers,
    data: payBody(),
  });
  save('pagsmile', 'trade-pay-200.json', `${origem} POST /trade/pay`, pay.status, pay.body);

  const query = await call({
    method: 'post',
    url: `${pagsmileUrl}/trade/query`,
    headers,
    data: {
      app_id: env.PAGSMILE_APP_ID,
      out_trade_no: outTradeNo,
      trade_no: pay.body?.trade_no,
      timestamp: utcTimestamp(),
    },
  });
  save('pagsmile', 'trade-query-200.json', `${origem} POST /trade/query`, query.status, query.body);

  const duplicate = await call({
    method: 'post',
    url: `${pagsmileUrl}/trade/pay`,
    headers,
    data: payBody(),
  });
  save(
    'pagsmile',
    'duplicate-out-trade-no.json',
    `${origem} POST /trade/pay repetindo o mesmo out_trade_no`,
    duplicate.status,
    duplicate.body,
  );

  const wrongKey = Buffer.from(`${env.PAGSMILE_APP_ID}:chave-errada`).toString('base64');
  const unauthorized = await call({
    method: 'post',
    url: `${pagsmileUrl}/trade/pay`,
    headers: { ...headers, Authorization: `Basic ${wrongKey}` },
    data: { ...payBody(), out_trade_no: `estante-${randomUUID()}` },
  });
  save(
    'pagsmile',
    'invalid-credential.json',
    `${origem} POST /trade/pay com security key errada`,
    unauthorized.status,
    unauthorized.body,
  );
}

(async () => {
  await juntosSeFaz();
  await pagsmile();
})();
