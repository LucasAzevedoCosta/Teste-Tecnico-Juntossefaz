// Banco real para os testes de integração (estante_test, preparado no globalSetup).
const { Pool } = require('pg');

const TABLES = [
  'payment_events',
  'affiliate_commissions',
  'payments',
  'order_items',
  'orders',
  'cart_items',
  'products',
  'employee_roles',
  'role_permissions',
  'roles',
  'permissions',
  'employees',
  'affiliates',
  'customers',
  'users',
];

function createTestPool() {
  return new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 5 });
}

/** Apaga os dados de todas as tabelas (a estrutura e schema_migrations continuam). */
async function resetData(pool) {
  await pool.query(`TRUNCATE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
}

module.exports = { createTestPool, resetData, TABLES };
