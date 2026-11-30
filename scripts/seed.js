// Coloca no banco os dados de exemplo e copia os PDFs dos e-books para STORAGE_DIR (ADR-019).
// Pode rodar várias vezes: nada é duplicado (ON CONFLICT) e o PDF só é copiado se faltar.
// Uso: npm run db:seed (dentro do Docker: make seed)
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const { Client } = require('pg');
const { PERMISSIONS, ROLES, USERS, PRODUCTS } = require('../db/seeds/data');

const EBOOKS_DIR = path.join(__dirname, '..', 'db', 'seeds', 'ebooks');
// Senha dos usuários de teste (documentada no README). Só para o ambiente de testes.
const TEST_PASSWORD = 'estante-teste-123';
const BCRYPT_COST = 10;

async function seedRolesAndPermissions(client) {
  for (const [code, description] of PERMISSIONS) {
    await client.query(
      `INSERT INTO permissions (code, description) VALUES ($1, $2)
       ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description`,
      [code, description],
    );
  }
  for (const [name, role] of Object.entries(ROLES)) {
    await client.query(
      `INSERT INTO roles (name, description) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description`,
      [name, role.description],
    );
    for (const code of role.permissions) {
      await client.query(
        `INSERT INTO role_permissions (role_id, permission_id)
         SELECT r.id, p.id FROM roles r, permissions p WHERE r.name = $1 AND p.code = $2
         ON CONFLICT DO NOTHING`,
        [name, code],
      );
    }
  }
}

async function seedUsers(client, passwordHash) {
  for (const user of USERS) {
    await client.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT ((lower(email))) DO NOTHING`,
      [user.name, user.email, passwordHash],
    );
    const { rows } = await client.query('SELECT id FROM users WHERE lower(email) = lower($1)', [
      user.email,
    ]);
    const userId = rows[0].id;

    if (user.customer) {
      await client.query('INSERT INTO customers (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [
        userId,
      ]);
    }
    if (user.affiliate) {
      await client.query(
        `INSERT INTO affiliates (user_id, code, commission_bps) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [userId, user.affiliate.code, user.affiliate.commissionBps],
      );
    }
    if (user.employee) {
      await client.query(
        `INSERT INTO employees (user_id, job_title, hired_at) VALUES ($1, $2, CURRENT_DATE)
         ON CONFLICT DO NOTHING`,
        [userId, user.employee.jobTitle],
      );
      await client.query(
        `INSERT INTO employee_roles (employee_id, role_id)
         SELECT $1, id FROM roles WHERE name = $2
         ON CONFLICT DO NOTHING`,
        [userId, user.employee.role],
      );
    }
  }
}

async function seedProducts(client) {
  for (const p of PRODUCTS) {
    await client.query(
      `INSERT INTO products (id, title, author, format, category, description, price_cents, cover_url, file_key, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title, author = EXCLUDED.author, format = EXCLUDED.format,
         category = EXCLUDED.category, description = EXCLUDED.description,
         price_cents = EXCLUDED.price_cents, cover_url = EXCLUDED.cover_url,
         file_key = EXCLUDED.file_key, active = EXCLUDED.active`,
      [
        p.id,
        p.title,
        p.author,
        p.format,
        p.category,
        p.description,
        p.priceCents,
        p.coverUrl,
        p.fileKey,
        p.active,
      ],
    );
  }
}

/** Copia os PDFs versionados em db/seeds/ebooks para o volume do storage. */
function copyEbooks(storageDir, log) {
  fs.mkdirSync(storageDir, { recursive: true });
  let copied = 0;
  for (const { fileKey } of PRODUCTS) {
    const target = path.join(storageDir, fileKey);
    if (fs.existsSync(target)) continue;
    fs.copyFileSync(path.join(EBOOKS_DIR, fileKey), target);
    copied += 1;
  }
  log(`e-books copiados para ${storageDir}: ${copied} (já existiam: ${PRODUCTS.length - copied})`);
}

async function seed(client, { storageDir, log = console.log }) {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, BCRYPT_COST); // antes da transação
  await client.query('BEGIN');
  try {
    await seedRolesAndPermissions(client);
    await seedUsers(client, passwordHash);
    await seedProducts(client);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
  log(`seed: ${PRODUCTS.length} produtos, ${USERS.length} usuários de teste, papéis e permissões`);
  copyEbooks(storageDir, log);
}

async function main() {
  require('dotenv').config({ quiet: true });
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await seed(client, { storageDir: process.env.STORAGE_DIR || 'storage/private' });
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = { seed, TEST_PASSWORD };
