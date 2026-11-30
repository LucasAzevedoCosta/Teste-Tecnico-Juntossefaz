// Regras do carrinho. Visitante: lista de ids na sessão (o controller guarda); logado: cart_items.
const { sumCents } = require('../domain/money');
const { NotFoundError, ConflictError } = require('../errors');

const MAX_GUEST_ITEMS = 50;

class CartService {
  constructor({ cart, products, orders, users }) {
    this.cart = cart;
    this.products = products;
    this.orders = orders;
    this.users = users;
  }

  async add({ userId, guestItems = [], productId }) {
    const product = await this.products.findActiveById(productId);
    if (!product) throw new NotFoundError('E-book não encontrado.');
    if (!userId) {
      const items = guestItems.includes(productId)
        ? guestItems
        : [...guestItems, productId].slice(-MAX_GUEST_ITEMS);
      return { guestItems: items, count: await this.count({ guestItems: items }) };
    }
    const [bought] = await this.orders.paidProductIds(userId, [productId]);
    if (bought) {
      throw new ConflictError(
        'Você já comprou este e-book. Ele está em "Meus livros".',
        'already_purchased',
      );
    }
    await this.users.ensureCustomer(userId);
    await this.cart.add(userId, productId);
    return { count: await this.cart.count(userId) };
  }

  async remove({ userId, guestItems = [], productId }) {
    if (!userId) {
      const items = guestItems.filter((id) => id !== productId);
      return { guestItems: items, count: await this.count({ guestItems: items }) };
    }
    await this.cart.remove(userId, productId);
    return { count: await this.cart.count(userId) };
  }

  /** Itens com o preço ATUAL do banco; produtos desativados saem e viram aviso (PAG-41). */
  async view({ userId, guestItems = [] }) {
    let items;
    let unavailable = [];
    if (userId) {
      const all = await this.cart.listItems(userId);
      items = all.filter((item) => item.active);
      unavailable = all.filter((item) => !item.active).map((item) => item.title);
    } else {
      items = await this.products.findActiveByIds(guestItems);
    }
    return {
      items,
      unavailable,
      count: items.length,
      totalCents: sumCents(items.map((item) => item.priceCents)),
    };
  }

  async count({ userId, guestItems = [] }) {
    if (userId) return this.cart.count(userId);
    return (await this.products.findActiveByIds(guestItems)).length;
  }

  /** No login, o carrinho do visitante vai para cart_items (ignora inativos e já comprados). */
  async mergeGuest(userId, guestItems) {
    const products = await this.products.findActiveByIds(guestItems);
    const bought = new Set(
      await this.orders.paidProductIds(
        userId,
        products.map((p) => p.id),
      ),
    );
    const toAdd = products.filter((p) => !bought.has(p.id));
    if (toAdd.length) await this.users.ensureCustomer(userId);
    for (const product of toAdd) await this.cart.add(userId, product.id);
  }
}

module.exports = CartService;
