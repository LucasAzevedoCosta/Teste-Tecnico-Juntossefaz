const User = require('./User');

// Perfil de cliente (tabela customers): quem compra na loja.
class Customer extends User {
  constructor(data) {
    super(data);
    this.acceptsMarketing = data.acceptsMarketing ?? false;
  }

  canBuy() {
    return this.isActive();
  }
}

module.exports = Customer;
