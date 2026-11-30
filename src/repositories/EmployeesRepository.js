// Funcionário com papéis e permissões, lido do banco a CADA requisição interna: remover um papel,
// desativar o funcionário ou bloquear o usuário vale na hora (PAG-46).
const Employee = require('../domain/Employee');

const FIND_WITH_PERMISSIONS = `
  SELECT u.id, u.name, u.email, u.status, e.job_title, e.status AS employee_status,
         COALESCE(array_agg(DISTINCT r.name) FILTER (WHERE r.name IS NOT NULL), '{}') AS roles,
         COALESCE(array_agg(DISTINCT p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
  FROM employees e
  JOIN users u ON u.id = e.user_id
  LEFT JOIN employee_roles er ON er.employee_id = e.user_id
  LEFT JOIN roles r ON r.id = er.role_id
  LEFT JOIN role_permissions rp ON rp.role_id = r.id
  LEFT JOIN permissions p ON p.id = rp.permission_id
  WHERE e.user_id = $1
  GROUP BY u.id, e.user_id`;

class EmployeesRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async findWithPermissions(userId) {
    const { rows } = await this.pool.query(FIND_WITH_PERMISSIONS, [userId]);
    const row = rows[0];
    if (!row) return null;
    return new Employee({
      id: row.id,
      name: row.name,
      email: row.email,
      status: row.status,
      jobTitle: row.job_title,
      employeeStatus: row.employee_status,
      roles: row.roles,
      permissions: row.permissions,
    });
  }
}

module.exports = EmployeesRepository;
