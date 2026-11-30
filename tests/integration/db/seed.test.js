const fs = require('fs');
const os = require('os');
const path = require('path');
const bcrypt = require('bcrypt');
const { createTestPool, resetData } = require('../../helpers/db');
const { seed, TEST_PASSWORD } = require('../../../scripts/seed');

const pool = createTestPool();
let storageDir;

async function runSeed() {
  const client = await pool.connect();
  try {
    await seed(client, { storageDir, log: () => {} });
  } finally {
    client.release();
  }
}

beforeAll(async () => {
  storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'estante-storage-'));
  await resetData(pool);
  await runSeed();
  await runSeed(); // rodar duas vezes não pode duplicar nada
});

afterAll(async () => {
  fs.rmSync(storageDir, { recursive: true, force: true });
  await pool.end();
});

const one = async (sql, params) => (await pool.query(sql, params)).rows[0];

describe('seed', () => {
  test('12 e-books, 1 inativo, preços de R$ 3,50 a R$ 14,00 em centavos', async () => {
    const row = await one(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE NOT active)::int AS inativos,
              min(price_cents) AS menor, max(price_cents) AS maior
       FROM products`,
    );
    expect(row).toEqual({ total: 12, inativos: 1, menor: 350, maior: 1400 });
  });

  test('usa só formatos aceitos pelo banco', async () => {
    const { rows } = await pool.query('SELECT DISTINCT format FROM products ORDER BY format');
    expect(rows.map((r) => r.format)).toEqual(['apostila', 'ebook', 'guia']);
  });

  test('copia o PDF de cada produto para STORAGE_DIR (ADR-019)', async () => {
    const { rows } = await pool.query('SELECT file_key FROM products');
    for (const { file_key: fileKey } of rows) {
      const file = path.join(storageDir, fileKey);
      expect(fs.existsSync(file)).toBe(true);
      expect(fs.readFileSync(file).subarray(0, 5).toString()).toBe('%PDF-');
    }
  });

  test('4 usuários de teste com senha em hash bcrypt', async () => {
    const { rows } = await pool.query('SELECT email, password_hash FROM users ORDER BY email');
    expect(rows.map((r) => r.email)).toEqual([
      'admin@estante.dev',
      'afiliado@estante.dev',
      'cliente@estante.dev',
      'suporte@estante.dev',
    ]);
    for (const row of rows) {
      expect(row.password_hash).toMatch(/^\$2[aby]\$1[0-2]\$/);
      await expect(bcrypt.compare(TEST_PASSWORD, row.password_hash)).resolves.toBe(true);
    }
  });

  test('afiliado com código parceiro-teste e 10% (1000 bps), também cliente', async () => {
    const row = await one(
      `SELECT a.code, a.commission_bps, (c.user_id IS NOT NULL) AS cliente
       FROM affiliates a JOIN users u ON u.id = a.user_id
       LEFT JOIN customers c ON c.user_id = u.id
       WHERE u.email = 'afiliado@estante.dev'`,
    );
    expect(row).toEqual({ code: 'parceiro-teste', commission_bps: 1000, cliente: true });
  });

  test('matriz de papéis e permissões da modelagem', async () => {
    const { rows } = await pool.query(
      `SELECT r.name, array_agg(p.code ORDER BY p.code) AS permissoes
       FROM roles r JOIN role_permissions rp ON rp.role_id = r.id
       JOIN permissions p ON p.id = rp.permission_id
       GROUP BY r.name ORDER BY r.name`,
    );
    expect(rows).toEqual([
      {
        name: 'admin',
        permissoes: [
          'affiliates:manage',
          'commissions:pay',
          'customers:read',
          'employees:manage',
          'orders:read',
          'orders:refund',
          'products:write',
        ],
      },
      { name: 'catalogo', permissoes: ['products:write'] },
      {
        name: 'financeiro',
        permissoes: ['affiliates:manage', 'commissions:pay', 'orders:read', 'orders:refund'],
      },
      { name: 'suporte', permissoes: ['customers:read', 'orders:read'] },
    ]);
  });

  test('admin tem papel admin e suporte tem papel suporte', async () => {
    const { rows } = await pool.query(
      `SELECT u.email, r.name FROM employee_roles er
       JOIN users u ON u.id = er.employee_id JOIN roles r ON r.id = er.role_id
       ORDER BY u.email`,
    );
    expect(rows).toEqual([
      { email: 'admin@estante.dev', name: 'admin' },
      { email: 'suporte@estante.dev', name: 'suporte' },
    ]);
  });
});

describe('seed sem usuários de teste (produção, achado A2)', () => {
  // Este bloco apaga os dados; ao terminar, volta o seed completo para os outros testes do arquivo.
  afterAll(async () => {
    await resetData(pool);
    await runSeed();
  });

  test('cria catálogo, papéis e permissões, mas nenhum usuário', async () => {
    await resetData(pool);
    const client = await pool.connect();
    try {
      await seed(client, { storageDir, testUsers: false, log: () => {} });
    } finally {
      client.release();
    }
    expect((await one('SELECT count(*)::int AS n FROM users')).n).toBe(0);
    expect((await one('SELECT count(*)::int AS n FROM employee_roles')).n).toBe(0);
    expect((await one('SELECT count(*)::int AS n FROM products')).n).toBe(12);
    expect((await one('SELECT count(*)::int AS n FROM roles')).n).toBe(4);
  });

  test('rodar de novo não desfaz mudanças feitas nos produtos', async () => {
    await pool.query(`UPDATE products SET price_cents = 1234 WHERE title = 'Contos de Bolso'`);
    const client = await pool.connect();
    try {
      await seed(client, { storageDir, testUsers: false, log: () => {} });
    } finally {
      client.release();
    }
    expect(
      (await one(`SELECT price_cents FROM products WHERE title = 'Contos de Bolso'`)).price_cents,
    ).toBe(1234);
  });
});
