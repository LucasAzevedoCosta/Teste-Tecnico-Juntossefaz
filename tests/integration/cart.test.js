const fs = require('fs');
const request = require('supertest');
const { buildTestApp } = require('../helpers/app');
const { getCsrf } = require('../helpers/csrf');
const { signUp, logIn } = require('../helpers/auth');
const { resetAndSeed, userIdByEmail, createPaidOrder } = require('../helpers/fixtures');
const { PRODUCTS } = require('../../db/seeds/data');
const { TEST_PASSWORD } = require('../../scripts/seed');

const { app, container } = buildTestApp();
const pool = container.pool;
let storageDir;

const [pix, financas, receitas] = PRODUCTS.filter((p) => p.active);
const inactive = PRODUCTS.find((p) => !p.active);

beforeAll(async () => {
  storageDir = await resetAndSeed(pool);
});
afterAll(async () => {
  fs.rmSync(storageDir, { recursive: true, force: true });
  await container.close();
});

async function addJson(agent, productId) {
  const csrf = await getCsrf(agent);
  return agent
    .post(`/carrinho/${productId}`)
    .set('Accept', 'application/json')
    .set('X-CSRF-Token', csrf);
}

const cartRows = async (userId) =>
  (await pool.query('SELECT product_id FROM cart_items WHERE user_id = $1', [userId])).rows;

describe('carrinho do visitante (REQ-11)', () => {
  test('formulário sem JavaScript: adiciona e redireciona para o carrinho', async () => {
    const agent = request.agent(app);
    const csrf = await getCsrf(agent);
    const res = await agent.post(`/carrinho/${pix.id}`).type('form').send({ _csrf: csrf });
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/carrinho');

    const page = await agent.get('/carrinho');
    expect(page.text).toContain(pix.title);
    expect(page.text).toContain('R$ 7,90');
    expect(page.text).toMatch(/data-cart-count[^>]*>1</);
  });

  test('com Accept JSON a mesma rota responde o contador (ARQ-22)', async () => {
    const agent = request.agent(app);
    const res = await addJson(agent, pix.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: 1 });
  });

  test('o mesmo e-book não entra duas vezes (PAG-42)', async () => {
    const agent = request.agent(app);
    await addJson(agent, pix.id);
    const second = await addJson(agent, pix.id);
    expect(second.body).toEqual({ count: 1 });
  });

  test('remover tira o item', async () => {
    const agent = request.agent(app);
    await addJson(agent, pix.id);
    await addJson(agent, financas.id);
    const csrf = await getCsrf(agent);
    const res = await agent
      .post(`/carrinho/${pix.id}/remover`)
      .set('Accept', 'application/json')
      .set('X-CSRF-Token', csrf);
    expect(res.body).toEqual({ count: 1 });
  });

  test('produto inativo ou id inválido: 404', async () => {
    const agent = request.agent(app);
    expect((await addJson(agent, inactive.id)).status).toBe(404);
    expect((await addJson(agent, 'nao-e-uuid')).status).toBe(404);
  });

  test('carrinho do visitante vai junto para a conta no login (REQ-10)', async () => {
    const { email, password } = await signUp(app);
    await request.agent(app); // nova sessão de visitante
    const visitor = request.agent(app);
    await addJson(visitor, pix.id);
    await addJson(visitor, receitas.id);

    const csrf = await getCsrf(visitor, '/entrar');
    await visitor.post('/entrar').type('form').send({ _csrf: csrf, email, password });

    const userId = await userIdByEmail(pool, email);
    const ids = (await cartRows(userId)).map((r) => r.product_id).sort();
    expect(ids).toEqual([pix.id, receitas.id].sort());
    const page = await visitor.get('/carrinho');
    expect(page.text).toMatch(/data-cart-count[^>]*>2</);
  });
});

describe('carrinho do cliente logado', () => {
  test('grava em cart_items sem preço e sem duplicar (PAG-42)', async () => {
    const { agent, email } = await signUp(app);
    await addJson(agent, pix.id);
    await addJson(agent, pix.id);
    const rows = await cartRows(await userIdByEmail(pool, email));
    expect(rows).toHaveLength(1);
    const { rows: columns } = await pool.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'cart_items'`,
    );
    expect(columns.map((c) => c.column_name)).not.toContain('price_cents');
  });

  test('total usa o preço atual do banco (PAG-41)', async () => {
    const { agent } = await signUp(app);
    await addJson(agent, financas.id);
    await pool.query('UPDATE products SET price_cents = 1500 WHERE id = $1', [financas.id]);
    const res = await agent.get('/carrinho').set('Accept', 'application/json');
    expect(res.body.totalCents).toBe(1500);
    expect(res.body.items[0]).toMatchObject({ id: financas.id, priceCents: 1500 });
    await pool.query('UPDATE products SET price_cents = $2 WHERE id = $1', [
      financas.id,
      financas.priceCents,
    ]);
  });

  test('produto desativado depois de adicionado sai do total e gera aviso (PAG-41)', async () => {
    const { agent } = await signUp(app);
    await addJson(agent, receitas.id);
    await addJson(agent, pix.id);
    await pool.query('UPDATE products SET active = false WHERE id = $1', [receitas.id]);
    const json = await agent.get('/carrinho').set('Accept', 'application/json');
    expect(json.body.items.map((i) => i.id)).toEqual([pix.id]);
    expect(json.body.totalCents).toBe(pix.priceCents);
    expect(json.body.unavailable).toEqual([receitas.title]);
    const page = await agent.get('/carrinho');
    expect(page.text).toContain('não está mais disponível');
    await pool.query('UPDATE products SET active = true WHERE id = $1', [receitas.id]);
  });

  test('e-book já comprado não entra e recebe mensagem clara (PAG-42)', async () => {
    const { agent, email } = await signUp(app);
    await createPaidOrder(pool, await userIdByEmail(pool, email), [pix.id]);
    const res = await addJson(agent, pix.id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('already_purchased');
    expect(res.body.error.message).toMatch(/Meus livros/);
  });

  test('funcionário também pode comprar: o perfil de cliente é criado na hora', async () => {
    const { agent } = await logIn(app, 'admin@estante.dev', TEST_PASSWORD);
    const res = await addJson(agent, pix.id);
    expect(res.status).toBe(200);
    const userId = await userIdByEmail(pool, 'admin@estante.dev');
    const { rows } = await pool.query('SELECT 1 FROM customers WHERE user_id = $1', [userId]);
    expect(rows).toHaveLength(1);
  });

  test('carrinho vazio mostra aviso e link para o catálogo', async () => {
    const { agent } = await signUp(app);
    const page = await agent.get('/carrinho');
    expect(page.text).toContain('Seu carrinho está vazio');
  });
});

describe('contador do carrinho em páginas de erro (relatório do teste manual de 01/12)', () => {
  test('a página de erro de um formulário (POST) mostra o contador certo', async () => {
    const { agent } = await signUp(app);
    await addJson(agent, pix.id);
    // POST de formulário que volta com erro: o checkout sem nome e com gateway inválido (422)
    const csrf = await getCsrf(agent, '/checkout');
    const res = await agent
      .post('/checkout')
      .type('form')
      .set('Accept', 'text/html')
      .send({ _csrf: csrf, name: '', email: 'x', gateway: 'paypal' });
    expect(res.status).toBe(422);
    expect(res.text).toMatch(/data-cart-count[^>]*>1</);
  });
});
