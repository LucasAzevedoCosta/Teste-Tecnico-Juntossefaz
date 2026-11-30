// Lê o token CSRF que as páginas colocam em <meta name="csrf-token" content="...">.
function csrfFrom(html) {
  const match = /<meta name="csrf-token" content="([a-f0-9]+)"/.exec(html);
  if (!match) throw new Error('A página não tem o token CSRF');
  return match[1];
}

/** Abre uma página com o agente (que guarda o cookie) e devolve o token CSRF dela. */
async function getCsrf(agent, url = '/') {
  const res = await agent.get(url).set('Accept', 'text/html');
  return csrfFrom(res.text);
}

module.exports = { csrfFrom, getCsrf };
