// Dados de apoio para os testes de integração, gravados direto no banco de teste.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { resetData } = require('./db');
const { seed } = require('../../scripts/seed');

/** Pasta temporária para os PDFs (o STORAGE_DIR dos testes). */
function makeStorageDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'estante-teste-'));
}

/** Banco limpo + seed (12 e-books, usuários de teste). Devolve a pasta temporária dos PDFs. */
async function resetAndSeed(pool, storageDir = makeStorageDir()) {
  await resetData(pool);
  const client = await pool.connect();
  try {
    await seed(client, { storageDir, log: () => {} });
  } finally {
    client.release();
  }
  return storageDir;
}

async function userIdByEmail(pool, email) {
  const { rows } = await pool.query('SELECT id FROM users WHERE lower(email) = lower($1)', [email]);
  return rows[0].id;
}

/** Pedido já pago com os produtos informados (preço e título atuais congelados). */
async function createPaidOrder(pool, userId, productIds) {
  const { rows: products } = await pool.query(
    'SELECT id, title, price_cents FROM products WHERE id = ANY($1::uuid[])',
    [productIds],
  );
  const total = products.reduce((sum, p) => sum + p.price_cents, 0);
  const { rows } = await pool.query(
    `INSERT INTO orders (user_id, amount_cents, status, paid_at)
     VALUES ($1, $2, 'paid', now()) RETURNING id`,
    [userId, total],
  );
  for (const p of products) {
    await pool.query(
      `INSERT INTO order_items (order_id, product_id, unit_price_cents, title)
       VALUES ($1, $2, $3, $4)`,
      [rows[0].id, p.id, p.price_cents, p.title],
    );
  }
  return rows[0].id;
}

module.exports = { resetAndSeed, makeStorageDir, userIdByEmail, createPaidOrder };
