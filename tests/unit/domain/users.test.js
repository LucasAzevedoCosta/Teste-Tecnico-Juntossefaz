const User = require('../../../src/domain/User');
const Customer = require('../../../src/domain/Customer');
const Affiliate = require('../../../src/domain/Affiliate');
const Employee = require('../../../src/domain/Employee');

const base = { id: 'u1', name: 'Ana', email: 'ana@estante.dev', status: 'active' };

describe('User (classe base)', () => {
  test('ativo ou bloqueado', () => {
    expect(new User(base).isActive()).toBe(true);
    expect(new User({ ...base, status: 'blocked' }).isActive()).toBe(false);
  });

  test('nunca carrega o hash da senha', () => {
    const user = new User({ ...base, passwordHash: '$2b$10$...', password_hash: '$2b$10$...' });
    expect(user).not.toHaveProperty('passwordHash');
    expect(user).not.toHaveProperty('password_hash');
  });
});

describe('Customer', () => {
  test('é um User e só compra se estiver ativo', () => {
    const customer = new Customer({ ...base, acceptsMarketing: true });
    expect(customer).toBeInstanceOf(User);
    expect(customer.acceptsMarketing).toBe(true);
    expect(customer.canBuy()).toBe(true);
    expect(new Customer({ ...base, status: 'blocked' }).canBuy()).toBe(false);
  });

  test('aceite de marketing é falso quando não informado', () => {
    expect(new Customer(base).acceptsMarketing).toBe(false);
  });
});

describe('Affiliate', () => {
  const affiliate = new Affiliate({
    ...base,
    code: 'parceiro-teste',
    commissionBps: 1000,
    affiliateStatus: 'active',
  });

  test('comissão de 10% sobre 999 centavos = 99, arredondada para baixo (PAG-40)', () => {
    expect(affiliate.commissionFor(999)).toBe(99);
    expect(affiliate.commissionFor(3990)).toBe(399);
    expect(affiliate.commissionFor(5)).toBe(0);
  });

  test('comissão recusa valor que não é centavo inteiro', () => {
    expect(() => affiliate.commissionFor(9.99)).toThrow(TypeError);
  });

  test('link de indicação usa o código', () => {
    expect(affiliate.referralLink('https://estante.dev')).toBe(
      'https://estante.dev/?ref=parceiro-teste',
    );
  });

  test('só ganha comissão se o usuário e o afiliado estiverem ativos', () => {
    expect(affiliate.canEarn()).toBe(true);
    expect(new Affiliate({ ...base, affiliateStatus: 'suspended' }).canEarn()).toBe(false);
    expect(new Affiliate({ ...base, status: 'blocked', affiliateStatus: 'active' }).canEarn()).toBe(
      false,
    );
  });
});

describe('Employee', () => {
  const employee = new Employee({
    ...base,
    jobTitle: 'Analista financeiro',
    employeeStatus: 'active',
    roles: ['financeiro'],
    permissions: ['orders:read', 'orders:refund'],
  });

  test('pergunta pela permissão, não pelo papel', () => {
    expect(employee.can('orders:refund')).toBe(true);
    expect(employee.can('employees:manage')).toBe(false);
    expect(employee.hasRole('financeiro')).toBe(true);
    expect(employee.hasRole('admin')).toBe(false);
  });

  test('funcionário inativo ou usuário bloqueado não pode nada (PAG-46)', () => {
    const data = { ...base, employeeStatus: 'active', permissions: ['orders:refund'] };
    expect(new Employee({ ...data, employeeStatus: 'inactive' }).can('orders:refund')).toBe(false);
    expect(new Employee({ ...data, status: 'blocked' }).can('orders:refund')).toBe(false);
  });

  test('sem papéis nem permissões informados, não pode nada', () => {
    const semNada = new Employee({ ...base, employeeStatus: 'active' });
    expect(semNada.roles).toEqual([]);
    expect(semNada.can('orders:read')).toBe(false);
  });
});
