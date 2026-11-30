// Sessão no servidor (ADR-008): o navegador guarda só o id num cookie httpOnly;
// os dados ficam na tabela "session" do Postgres (connect-pg-simple, ARQ-25).
const session = require('express-session');

const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

function sessionMiddleware({ store, config }) {
  if (!store && config.isProduction) {
    throw new Error('Em produção o app precisa de um sessionStore no Postgres (ARQ-25).');
  }
  return session({
    name: 'estante.sid',
    secret: config.sessionSecret,
    store: store ?? new session.MemoryStore(), // memória só em testes unitários
    resave: false,
    saveUninitialized: false, // só cria sessão quando algo é guardado nela
    cookie: {
      httpOnly: true, // JavaScript da página não lê o cookie
      sameSite: 'lax', // outro site não envia o cookie em POST (ajuda contra CSRF)
      secure: config.isProduction, // só por HTTPS em produção
      maxAge: SEVEN_DAYS,
    },
  });
}

module.exports = { sessionMiddleware };
