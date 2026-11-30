const User = require('./User');
const { assertCents } = require('./money');

// Perfil de afiliado (tabela affiliates): divulga um link e ganha comissão nos pedidos pagos.
class Affiliate extends User {
  constructor(data) {
    super(data);
    this.code = data.code;
    this.commissionBps = data.commissionBps; // basis points: 1000 = 10%
    this.affiliateStatus = data.affiliateStatus; // 'active' | 'suspended'
  }

  referralLink(baseUrl) {
    return `${baseUrl}/?ref=${this.code}`;
  }

  /** Comissão em centavos, só com inteiros e arredondada para baixo: 999 a 1000 bps = 99 (PAG-40). */
  commissionFor(amountCents) {
    assertCents(amountCents);
    return Math.floor((amountCents * this.commissionBps) / 10000);
  }

  canEarn() {
    return this.isActive() && this.affiliateStatus === 'active';
  }
}

module.exports = Affiliate;
