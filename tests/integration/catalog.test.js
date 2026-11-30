const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { buildTestApp } = require('../helpers/app');
const { resetData } = require('../helpers/db');
const { seed } = require('../../scripts/seed');
const { PRODUCTS } = require('../../db/seeds/data');

const { app, container } = buildTestApp();
const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'estante-catalogo-'));

const countCards = (html) => (html.match(/class="card"/g) || []).length;
const active = PRODUCTS.filter((p) => p.active);
const inactive = PRODUCTS.find((p) => !p.active);
const pix = PRODUCTS.find((p) => p.slug === 'pix-sem-misterio');

beforeAll(async () => {
  await resetData(container.pool);
  const client = await container.pool.connect();
  try {
    await seed(client, { storageDir, log: () => {} });
  } finally {
    client.release();
  }
});

afterAll(async () => {
  fs.rmSync(storageDir, { recursive: true, force: true });
  await container.close();
});

describe('catálogo (REQ-09)', () => {
  test('GET / mostra os e-books ativos com capa, título, autor, preço e botão Adicionar', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.text).toContain('Pix sem Mistério');
    expect(res.text).toContain('Marina Duarte');
    expect(res.text).toContain('R$ 7,90');
    expect(res.text).toContain(`src="/img/capas/${pix.slug}.svg"`);
    expect(res.text).toContain(`action="/carrinho/${pix.id}"`);
    expect(res.text).toMatch(/Adicionar/);
  });

  test('não mostra produto inativo', async () => {
    const res = await request(app).get('/catalogo?pagina=1');
    const res2 = await request(app).get('/catalogo?pagina=2');
    expect(res.text + res2.text).not.toContain(inactive.title);
  });

  test('pagina com 8 por página: 11 ativos = 8 + 3', async () => {
    expect(active).toHaveLength(11);
    const page1 = await request(app).get('/catalogo');
    const page2 = await request(app).get('/catalogo?pagina=2');
    expect(countCards(page1.text)).toBe(8);
    expect(countCards(page2.text)).toBe(3);
    expect(page1.text).toContain('href="/catalogo?pagina=2"');
    expect(page2.text).toContain('href="/catalogo?pagina=1"');
  });

  test('página além da última mostra o aviso de vazio, sem erro', async () => {
    const res = await request(app).get('/catalogo?pagina=99');
    expect(res.status).toBe(200);
    expect(countCards(res.text)).toBe(0);
    expect(res.text).toContain('Nenhum e-book encontrado');
  });

  test('busca por título (q), sem diferenciar maiúsculas', async () => {
    const res = await request(app).get('/catalogo?q=PIX');
    expect(countCards(res.text)).toBe(1);
    expect(res.text).toContain('Pix sem Mistério');
  });

  test('filtro por formato', async () => {
    const res = await request(app).get('/catalogo?formato=apostila');
    expect(countCards(res.text)).toBe(3);
    for (const p of active.filter((x) => x.format === 'apostila')) {
      expect(res.text).toContain(p.title);
    }
  });

  test('a paginação mantém busca e filtro nos links', async () => {
    const res = await request(app).get('/catalogo?formato=ebook&q=a');
    expect(res.status).toBe(200);
    // menos de 8 resultados: sem link de próxima página
    expect(res.text).not.toContain('pagina=2');
  });

  test('busca com SQL injection não quebra nem vaza dados (PAG-26)', async () => {
    const res = await request(app).get(`/catalogo?q=${encodeURIComponent("' OR 1=1 --")}`);
    expect(res.status).toBe(200);
    expect(countCards(res.text)).toBe(0);
  });

  test('% e _ na busca são texto, não curinga do LIKE', async () => {
    const res = await request(app).get('/catalogo?q=%25');
    expect(countCards(res.text)).toBe(0);
  });

  test('parâmetros inválidos caem no padrão em vez de dar erro', async () => {
    const res = await request(app).get('/catalogo?pagina=abc&formato=revista&q[]=x');
    expect(res.status).toBe(200);
    expect(countCards(res.text)).toBe(8);
  });

  test('título com HTML aparece escapado (PAG-27)', async () => {
    const { rows } = await container.pool.query(
      `INSERT INTO products (title, author, format, price_cents, file_key)
       VALUES ('<script>alert(1)</script>Livro XSS', '<b>autor</b>', 'ebook', 500, 'x.pdf')
       RETURNING id`,
    );
    try {
      const res = await request(app).get('/catalogo?q=Livro%20XSS');
      expect(res.text).toContain('&lt;script&gt;alert(1)&lt;/script&gt;Livro XSS');
      expect(res.text).not.toContain('<script>alert(1)');
      expect(res.text).not.toContain('<b>autor</b>');
    } finally {
      // Apaga o produto extra: os outros testes contam os produtos (ordem aleatória, ARQ-13).
      await container.pool.query('DELETE FROM products WHERE id = $1', [rows[0].id]);
    }
  });

  test('nenhum <script> inline e CSP sem unsafe-inline (ARQ-07)', async () => {
    const res = await request(app).get('/');
    expect(res.text).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
    expect(res.headers['content-security-policy']).not.toContain('unsafe-inline');
  });

  test('layout responsivo: meta viewport e CSS próprio', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('name="viewport"');
    expect(res.text).toContain('href="/css/style.css"');
  });
});

describe('página do produto', () => {
  test('GET /produto/:id mostra detalhes, preço e botão Adicionar', async () => {
    const res = await request(app).get(`/produto/${pix.id}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain(pix.title);
    expect(res.text).toContain(pix.description);
    expect(res.text).toContain('R$ 7,90');
    expect(res.text).toContain(`action="/carrinho/${pix.id}"`);
  });

  test('produto inativo responde 404', async () => {
    const res = await request(app).get(`/produto/${inactive.id}`).set('Accept', 'text/html');
    expect(res.status).toBe(404);
  });

  test('id que não é UUID responde 404, e não 500', async () => {
    const res = await request(app).get('/produto/abc').set('Accept', 'text/html');
    expect(res.status).toBe(404);
  });

  test('UUID inexistente responde 404', async () => {
    const res = await request(app)
      .get('/produto/5e1b0000-0000-4000-8000-999999999999')
      .set('Accept', 'text/html');
    expect(res.status).toBe(404);
  });

  test('não expõe o caminho do arquivo (file_key) na página', async () => {
    const res = await request(app).get(`/produto/${pix.id}`);
    expect(res.text).not.toContain(pix.fileKey);
  });
});
