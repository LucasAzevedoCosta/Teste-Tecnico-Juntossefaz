const User = require('./User');

// Perfil de funcionário (tabela employees). Só funcionários têm papéis, e cada papel libera
// permissões. O código pergunta sempre pela permissão (can), nunca pelo nome do papel.
class Employee extends User {
  constructor(data) {
    super(data);
    this.jobTitle = data.jobTitle;
    this.employeeStatus = data.employeeStatus; // 'active' | 'inactive'
    this.roles = data.roles ?? [];
    this.permissions = new Set(data.permissions ?? []);
  }

  hasRole(name) {
    return this.roles.includes(name);
  }

  can(permission) {
    return this.isActive() && this.employeeStatus === 'active' && this.permissions.has(permission);
  }
}

module.exports = Employee;
