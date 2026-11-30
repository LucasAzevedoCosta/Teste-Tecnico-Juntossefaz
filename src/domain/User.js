// Classe base de todas as pessoas (tabela users). Os perfis Customer, Affiliate e Employee herdam dela.
// O hash da senha nunca entra no objeto: só o repositório de autenticação lê essa coluna.
class User {
  constructor({ id, name, email, status }) {
    this.id = id;
    this.name = name;
    this.email = email;
    this.status = status; // 'active' | 'blocked'
  }

  isActive() {
    return this.status === 'active';
  }
}

module.exports = User;
