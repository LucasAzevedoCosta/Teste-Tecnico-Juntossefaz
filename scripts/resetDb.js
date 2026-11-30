// Recria o banco do zero: apaga todas as tabelas, aplica as migrations e roda o seed.
// Recusa rodar em produção. Uso: npm run db:reset (dentro do Docker: make reset)
const { Client } = require('pg');
const { migrate } = require('./migrate');
const { seed, seedOptionsFromEnv } = require('./seed');

async function main() {
  require('dotenv').config({ quiet: true });
  if (process.env.NODE_ENV === 'production') {
    throw new Error('db:reset não roda com NODE_ENV=production.');
  }
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    console.log('banco apagado');
    await migrate(client);
    await seed(client, {
      storageDir: process.env.STORAGE_DIR || 'storage/private',
      ...seedOptionsFromEnv(process.env),
    });
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
