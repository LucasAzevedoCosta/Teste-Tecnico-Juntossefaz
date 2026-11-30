// Programa de afiliados: ativar o perfil com a mesma conta e acompanhar as comissões.
const { randomInt } = require('crypto');

const UNIQUE_VIOLATION = '23505';
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const STATUSES = ['pending', 'available', 'paid', 'cancelled'];

/** "Bruna Lima" -> "bruna-lima" (sem acentos, só a-z, 0-9 e hífen, até 15 caracteres). */
function slugify(name) {
  const slug = String(name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 15)
    .replace(/-+$/g, '');
  return slug.length >= 3 ? slug : 'afiliado';
}

const randomSuffix = () =>
  Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

class AffiliateService {
  constructor({ affiliates, logger, suffix = randomSuffix }) {
    Object.assign(this, { affiliates, logger });
    this.suffix = suffix;
  }

  /** Ativa o perfil de afiliado (idempotente). Código: nome + 4 caracteres aleatórios. */
  async activate(user) {
    const existing = await this.affiliates.findByUserId(undefined, user.id);
    if (existing) return existing;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = `${slugify(user.name)}-${this.suffix()}`;
      try {
        await this.affiliates.create(user.id, code);
        this.logger.info({ userId: user.id, code }, 'perfil de afiliado ativado');
        return this.affiliates.findByUserId(undefined, user.id);
      } catch (err) {
        if (err.code !== UNIQUE_VIOLATION) throw err;
        // Código repetido (ou ativação em paralelo): tenta outro / devolve o que já existe.
        const now = await this.affiliates.findByUserId(undefined, user.id);
        if (now) return now;
      }
    }
    throw new Error('Não foi possível gerar um código de afiliado.');
  }

  /** Dados do painel, ou null se a pessoa ainda não é afiliada. */
  async panel(userId) {
    const affiliate = await this.affiliates.findByUserId(undefined, userId);
    if (!affiliate) return null;
    await this.affiliates.promoteAvailable(userId);
    const rows = await this.affiliates.totalsByStatus(userId);
    const totals = Object.fromEntries(
      STATUSES.map((status) => [
        status,
        rows.find((row) => row.status === status) ?? { status, quantity: 0, amountCents: 0 },
      ]),
    );
    return { affiliate, totals, recent: await this.affiliates.recentCommissions(userId) };
  }
}

module.exports = AffiliateService;
module.exports.slugify = slugify;
