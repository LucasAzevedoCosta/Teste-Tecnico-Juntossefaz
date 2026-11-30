// Tabelas de transição de status (PAG-05). Só as setas daqui são permitidas;
// qualquer outra mudança lança ConflictError (409) e nada é alterado no banco.
const { ConflictError } = require('../errors');

const PAYMENT_STATUSES = ['pending', 'approved', 'declined', 'cancelled', 'expired', 'refunded'];
const ORDER_STATUSES = ['pending', 'paid', 'cancelled', 'refunded'];

const PAYMENT_TRANSITIONS = {
  pending: ['approved', 'declined', 'cancelled', 'expired'],
  approved: ['refunded'],
  declined: [],
  cancelled: [],
  expired: [],
  refunded: [],
};

const ORDER_TRANSITIONS = {
  pending: ['paid', 'cancelled'],
  paid: ['refunded'],
  cancelled: [],
  refunded: [],
};

function allowed(table, from, to) {
  return Object.hasOwn(table, from) && table[from].includes(to);
}

function canChangePayment(from, to) {
  return allowed(PAYMENT_TRANSITIONS, from, to);
}

function canChangeOrder(from, to) {
  return allowed(ORDER_TRANSITIONS, from, to);
}

function assertPaymentTransition(from, to) {
  if (!canChangePayment(from, to)) {
    throw new ConflictError(
      `O pagamento não pode passar de "${from}" para "${to}".`,
      'invalid_transition',
    );
  }
}

function assertOrderTransition(from, to) {
  if (!canChangeOrder(from, to)) {
    throw new ConflictError(
      `O pedido não pode passar de "${from}" para "${to}".`,
      'invalid_transition',
    );
  }
}

module.exports = {
  PAYMENT_STATUSES,
  ORDER_STATUSES,
  canChangePayment,
  canChangeOrder,
  assertPaymentTransition,
  assertOrderTransition,
};
