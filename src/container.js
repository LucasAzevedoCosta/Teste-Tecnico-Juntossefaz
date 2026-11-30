// Composition root: o único lugar que cria as dependências e as entrega pelo construtor.
// Nos testes, os services recebem versões falsas em vez destas (ARQ-02).
const { Pool } = require('pg');
const HealthRepository = require('./repositories/HealthRepository');
const HealthService = require('./services/HealthService');
const ProductsRepository = require('./repositories/ProductsRepository');
const CatalogService = require('./services/CatalogService');
const { buildGatewayRegistry } = require('./gateways/registry');

function createContainer(config, { logger }) {
  // Um único Pool para o app inteiro (ARQ-09).
  const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
  pool.on('error', (err) => logger.error({ err }, 'erro numa conexão ociosa do Postgres'));

  const repos = {
    health: new HealthRepository(pool),
    products: new ProductsRepository(pool),
  };

  const gateways = buildGatewayRegistry(config, { logger });

  const services = {
    health: new HealthService({ health: repos.health, gateways }),
    catalog: new CatalogService({ products: repos.products }),
  };

  async function close() {
    await pool.end();
  }

  return { pool, repos, gateways, services, close };
}

module.exports = { createContainer };
