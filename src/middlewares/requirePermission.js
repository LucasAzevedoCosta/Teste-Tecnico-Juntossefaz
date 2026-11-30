// Rota interna: exige funcionário ATIVO, usuário ativo e a permissão pedida (PAG-45, PAG-46).
// As permissões são lidas do banco a cada requisição, então mudanças valem na hora.
const { ForbiddenError } = require('../errors');

function requirePermission(permission, { admin }) {
  return async (req, _res, next) => {
    const employee = await admin.employee(req.session.user.id);
    if (!employee || !employee.can(permission)) {
      return next(new ForbiddenError('Você não tem permissão para acessar esta área.'));
    }
    req.employee = employee;
    next();
  };
}

module.exports = { requirePermission };
