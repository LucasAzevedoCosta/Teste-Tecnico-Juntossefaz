const request = require('supertest');
const { buildTestApp } = require('../helpers/app');
const { getCsrf } = require('../helpers/csrf');
const { signUp, logIn, uniqueEmail } = require('../helpers/auth');

const { app, container } = buildTestApp();
afterAll(() => container.close());

const sessionCookie = (res) =>
  (res.headers['set-cookie'] || []).find((c) => c.startsWith('estante.sid='))?.split(';')[0];

describe('cadastro (REQ-10)', () => {
  test('cria users e customers juntos e já entra na conta', async () => {
    const email = uniqueEmail();
    const { agent } = await signUp(app, { name: 'Ana Souza', email });

    const { rows } = await container.pool.query(
      `SELECT u.name, u.password_hash, (c.user_id IS NOT NULL) AS cliente
       FROM users u LEFT JOIN customers c ON c.user_id = u.id WHERE u.email = $1`,
      [email],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].cliente).toBe(true);
    expect(rows[0].password_hash).toMatch(/^\$2b\$1[0-2]\$/); // bcrypt, custo 10 a 12

    const home = await agent.get('/');
    expect(home.text).toContain('Sair');
    expect(home.text).toContain('Meus pedidos');
  });

  test('e-mail já cadastrado, mesmo com maiúsculas, recebe 409 e não duplica', async () => {
    const email = uniqueEmail();
    await signUp(app, { email });
    const agent = request.agent(app);
    const csrf = await getCsrf(agent, '/cadastro');
    const res = await agent.post('/cadastro').type('form').send({
      _csrf: csrf,
      name: 'Outra Pessoa',
      email: email.toUpperCase(),
      password: 'outra-senha-123',
      passwordConfirmation: 'outra-senha-123',
    });
    expect(res.status).toBe(409);
    expect(res.text).toContain('já tem cadastro');
    const { rows } = await container.pool.query(
      'SELECT count(*)::int AS total FROM users WHERE lower(email) = lower($1)',
      [email],
    );
    expect(rows[0].total).toBe(1);
  });

  test('dados inválidos recebem 422 com mensagem por campo, validados no servidor (ARQ-21)', async () => {
    const agent = request.agent(app);
    const csrf = await getCsrf(agent, '/cadastro');
    const res = await agent.post('/cadastro').type('form').send({
      _csrf: csrf,
      name: 'A',
      email: 'nao-e-email',
      password: '123',
      passwordConfirmation: '456',
    });
    expect(res.status).toBe(422);
    expect(res.text).toContain('E-mail inválido');
    expect(res.text).toContain('pelo menos 8 caracteres');
    expect(res.text).toContain('As senhas não conferem');
  });
});

describe('login e sessão (PAG-43, PAG-44)', () => {
  test('troca o id da sessão no login (regenerate)', async () => {
    const { email, password } = await signUp(app);
    const agent = request.agent(app);
    const page = await agent.get('/entrar');
    const before = sessionCookie(page);
    const csrf = /<meta name="csrf-token" content="([a-f0-9]+)"/.exec(page.text)[1];
    const res = await agent.post('/entrar').type('form').send({ _csrf: csrf, email, password });
    expect(res.status).toBe(302);
    const after = sessionCookie(res);
    expect(after).toBeDefined();
    expect(after).not.toBe(before);
  });

  test('e-mail inexistente e senha errada recebem a mesma resposta', async () => {
    const { email } = await signUp(app);
    const wrongPassword = await logIn(app, email, 'senha-errada-123');
    const unknownEmail = await logIn(app, uniqueEmail('ninguem'), 'senha-errada-123');

    expect(wrongPassword.res.status).toBe(401);
    expect(unknownEmail.res.status).toBe(401);
    const message = (res) => /<p class="form-error"[^>]*>([^<]+)</.exec(res.text)?.[1];
    expect(message(wrongPassword.res)).toBe('E-mail ou senha inválidos.');
    expect(message(unknownEmail.res)).toBe(message(wrongPassword.res));
  });

  test('usuário bloqueado recebe a mesma mensagem', async () => {
    const { email, password } = await signUp(app);
    await container.pool.query(`UPDATE users SET status = 'blocked' WHERE email = $1`, [email]);
    const { res } = await logIn(app, email, password);
    expect(res.status).toBe(401);
    expect(res.text).toContain('E-mail ou senha inválidos.');
  });

  test('login aceita o e-mail com maiúsculas e espaços', async () => {
    const { email, password } = await signUp(app);
    const { res } = await logIn(app, `  ${email.toUpperCase()} `, password);
    expect(res.status).toBe(302);
  });

  test('volta para a página pedida em "next", mas nunca para outro site', async () => {
    const { email, password } = await signUp(app);
    for (const [next, expected] of [
      ['/carrinho', '/carrinho'],
      ['//site-malicioso.com', '/'],
      ['https://site-malicioso.com', '/'],
    ]) {
      const agent = request.agent(app);
      const csrf = await getCsrf(agent, '/entrar');
      const res = await agent
        .post('/entrar')
        .type('form')
        .send({ _csrf: csrf, email, password, next });
      expect(res.headers.location).toBe(expected);
    }
  });

  test('a sessão fica no Postgres e vale num app novo com o mesmo banco (ARQ-25)', async () => {
    const { email, password } = await signUp(app);
    const { res } = await logIn(app, email, password);
    const cookie = sessionCookie(res);

    const other = buildTestApp();
    const home = await request(other.app).get('/').set('Cookie', cookie);
    expect(home.text).toContain('Sair');
    await other.container.close();
  });

  test('sair destrói a sessão: o cookie antigo deixa de valer', async () => {
    const { email, password } = await signUp(app);
    const { agent, res } = await logIn(app, email, password);
    const oldCookie = sessionCookie(res);

    const csrf = await getCsrf(agent, '/');
    const out = await agent.post('/sair').type('form').send({ _csrf: csrf });
    expect(out.status).toBe(302);

    const home = await request(app).get('/').set('Cookie', oldCookie);
    expect(home.text).not.toContain('Sair');
    expect(home.text).toContain('Entrar');
  });

  test('sair sem token CSRF recebe 403', async () => {
    const { agent } = await signUp(app);
    const res = await agent.post('/sair').set('Accept', 'application/json');
    expect(res.status).toBe(403);
  });
});

describe('limite de tentativas de login (relatório do teste manual de 01/12)', () => {
  // App próprio: o contador do rate limit fica na memória de cada app.
  const fresh = buildTestApp();
  afterAll(() => fresh.container.close());

  async function wrongLogin(email) {
    const agent = request.agent(fresh.app);
    const csrf = await getCsrf(agent, '/entrar');
    return agent.post('/entrar').type('form').send({ _csrf: csrf, email, password: 'errada-123' });
  }

  test('cadastro e e-mail repetido não consomem as 5 tentativas de login daquele e-mail', async () => {
    const email = uniqueEmail('limite');
    await signUp(fresh.app, { email }); // 1 POST /cadastro
    const repeat = request.agent(fresh.app);
    const csrf = await getCsrf(repeat, '/cadastro');
    await repeat.post('/cadastro').type('form').send({
      _csrf: csrf,
      name: 'Outra',
      email: email.toUpperCase(),
      password: 'senha-forte-123',
      passwordConfirmation: 'senha-forte-123',
    }); // 2º POST /cadastro com o mesmo e-mail

    for (let i = 1; i <= 5; i += 1) {
      expect((await wrongLogin(email)).status).toBe(401);
    }
    expect((await wrongLogin(email)).status).toBe(429); // só a 6ª tentativa de login bloqueia
  });

  test('tentativas com outros e-mails do mesmo IP não contam para este e-mail', async () => {
    for (let i = 0; i < 4; i += 1) await wrongLogin(uniqueEmail('outro'));
    const email = uniqueEmail('alvo');
    for (let i = 1; i <= 5; i += 1) {
      expect((await wrongLogin(email)).status).toBe(401);
    }
  });
});
