// Área do cliente: histórico de pedidos, e-books comprados e download protegido.
const path = require('path');
const { NotFoundError, ForbiddenError } = require('../errors');

class AccountService {
  constructor({ orders, storage, logger }) {
    Object.assign(this, { orders, storage, logger });
  }

  listOrders(userId) {
    return this.orders.listForOwner(userId);
  }

  listBooks(userId) {
    return this.orders.purchasedBooks(userId);
  }

  /**
   * Arquivo para download. A URL traz só o productId; o caminho vem do banco (file_key) e é
   * conferido dentro de STORAGE_DIR (ARQ-23). Pedido não pago: 403 (PAG-20).
   */
  async getDownload(userId, productId) {
    const info = await this.orders.downloadInfo(userId, productId);
    if (!info) throw new NotFoundError('E-book não encontrado nos seus pedidos.');
    if (!info.paid) {
      throw new ForbiddenError(
        'Este e-book ainda não foi pago. O download libera após a aprovação.',
      );
    }
    const filePath = await this.storage.resolve(info.fileKey);
    if (!filePath) {
      this.logger.error(
        { productId, fileKey: info.fileKey },
        'arquivo do e-book não encontrado no storage',
      );
      throw new NotFoundError('Arquivo indisponível no momento. Fale com o suporte.');
    }
    return { filePath, fileName: path.basename(filePath) };
  }
}

module.exports = AccountService;
