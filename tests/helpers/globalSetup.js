// Roda uma vez antes dos testes de integração:
// cria o banco estante_test (se faltar), apaga tudo e aplica as migrations do zero.
const { Client } = require('pg');

module.exports = async function globalSetup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL não definida. Rode os testes com "make test".');
  }

  const dbName = new URL(url).pathname.slice(1);
  // Nome de banco não pode ser parâmetro ($1) no CREATE DATABASE; por isso a validação rígida.
  if (!/^[a-z_][a-z0-9_]*$/.test(dbName) || !dbName.endsWith('_test')) {
    throw new Error(`Banco de teste inválido: "${dbName}" (precisa terminar em _test).`);
  }

  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (rowCount === 0) await admin.query(`CREATE DATABASE ${dbName}`);
  await admin.end();

  const db = new Client({ connectionString: url });
  await db.connect();
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  const { migrate } = require('../../scripts/migrate');
  await migrate(db, { log: () => {} });
  await db.end();
};
