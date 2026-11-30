// Executa várias consultas como uma unidade: ou tudo é gravado (COMMIT) ou nada (ROLLBACK).
// Regra de ouro 6: nunca chame um gateway (HTTP) dentro da função passada aqui.
async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {}); // a conexão pode ter caído; o erro original importa mais
    throw err;
  } finally {
    client.release(); // devolve a conexão ao pool em qualquer caso (ARQ-04)
  }
}

module.exports = { withTransaction };
