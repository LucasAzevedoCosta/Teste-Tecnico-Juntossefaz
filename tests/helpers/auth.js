// Ajudantes de login para os testes de integração (agente supertest guarda o cookie).
const request = require('supertest');
const { getCsrf } = require('./csrf');

let counter = 0;
const uniqueEmail = (prefix = 'cliente') => {
  counter += 1;
  return `${prefix}${Date.now()}${counter}@estante.dev`;
};

/** Cria uma conta pelo formulário e devolve o agente já logado. */
async function signUp(
  app,
  { name = 'Cliente Teste', email = uniqueEmail(), password = 'senha-forte-123' } = {},
) {
  const agent = request.agent(app);
  const csrf = await getCsrf(agent, '/cadastro');
  const res = await agent
    .post('/cadastro')
    .type('form')
    .send({ _csrf: csrf, name, email, password, passwordConfirmation: password });
  if (res.status !== 302) throw new Error(`cadastro falhou: ${res.status}`);
  return { agent, email, password };
}

/** Faz login pelo formulário com um agente novo. */
async function logIn(app, email, password) {
  const agent = request.agent(app);
  const csrf = await getCsrf(agent, '/entrar');
  const res = await agent.post('/entrar').type('form').send({ _csrf: csrf, email, password });
  return { agent, res };
}

module.exports = { signUp, logIn, uniqueEmail };
