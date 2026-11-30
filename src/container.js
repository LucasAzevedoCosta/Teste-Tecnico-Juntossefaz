// Composition root: o único lugar que cria as dependências e as entrega pelo construtor.
// Nos testes, os services recebem versões falsas em vez destas (ARQ-02).
const { Pool } = require('pg');
const session = require('express-session');
const PgSessionStore = require('connect-pg-simple')(session);
const { withTransaction } = require('./repositories/db');
const HealthRepository = require('./repositories/HealthRepository');
const ProductsRepository = require('./repositories/ProductsRepository');
const UsersRepository = require('./repositories/UsersRepository');
const CartRepository = require('./repositories/CartRepository');
const OrdersRepository = require('./repositories/OrdersRepository');
const PaymentsRepository = require('./repositories/PaymentsRepository');
const AffiliatesRepository = require('./repositories/AffiliatesRepository');
const HealthService = require('./services/HealthService');
const CatalogService = require('./services/CatalogService');
const AuthService = require('./services/AuthService');
const CartService = require('./services/CartService');
const CheckoutService = require('./services/CheckoutService');
const PaymentService = require('./services/PaymentService');
const AccountService = require('./services/AccountService');
const AffiliateService = require('./services/AffiliateService');
const AdminService = require('./services/AdminService');
const EmployeesRepository = require('./repositories/EmployeesRepository');
const PrivateStorage = require('./storage/PrivateStorage');
const { buildGatewayRegistry } = require('./gateways/registry');

function createContainer(config, { logger, clock = { now: () => new Date() } }) {
  // Um único Pool para o app inteiro (ARQ-09).
  const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
  pool.on('error', (err) => logger.error({ err }, 'erro numa conexão ociosa do Postgres'));

  // Sessões no Postgres (ARQ-25); a tabela "session" é criada na primeira vez.
  const sessionStore = new PgSessionStore({
    pool,
    tableName: 'session',
    createTableIfMissing: true,
  });

  // Os services recebem só esta função, não o pool: assim não conhecem o pg (ARQ-02).
  const transaction = (fn) => withTransaction(pool, fn);

  const repos = {
    health: new HealthRepository(pool),
    products: new ProductsRepository(pool),
    users: new UsersRepository(pool),
    cart: new CartRepository(pool),
    orders: new OrdersRepository(pool),
    payments: new PaymentsRepository(pool),
    affiliates: new AffiliatesRepository(pool),
    employees: new EmployeesRepository(pool),
  };

  const gateways = buildGatewayRegistry(config, { logger, clock });
  const storage = new PrivateStorage(config.storageDir);

  const services = {
    health: new HealthService({ health: repos.health, gateways }),
    catalog: new CatalogService({ products: repos.products }),
    auth: new AuthService({ users: repos.users, transaction }),
    cart: new CartService({
      cart: repos.cart,
      products: repos.products,
      orders: repos.orders,
      users: repos.users,
    }),
    checkout: new CheckoutService({
      transaction,
      cart: repos.cart,
      orders: repos.orders,
      payments: repos.payments,
      affiliates: repos.affiliates,
      gateways,
      logger,
    }),
    payments: new PaymentService({
      transaction,
      payments: repos.payments,
      orders: repos.orders,
      affiliates: repos.affiliates,
      gateways,
      logger,
      clock,
    }),
    account: new AccountService({ orders: repos.orders, storage, logger }),
    affiliates: new AffiliateService({ affiliates: repos.affiliates, logger }),
    admin: new AdminService({
      transaction,
      employees: repos.employees,
      orders: repos.orders,
      payments: repos.payments,
      affiliates: repos.affiliates,
      logger,
    }),
  };

  async function close() {
    sessionStore.close(); // para o timer que limpa sessões vencidas
    await pool.end();
  }

  return { pool, repos, gateways, services, sessionStore, transaction, close };
}

module.exports = { createContainer };
