const {
  PAYMENT_STATUSES,
  ORDER_STATUSES,
  canChangePayment,
  assertPaymentTransition,
  canChangeOrder,
  assertOrderTransition,
} = require('../../../src/domain/paymentStatus');
const { ConflictError } = require('../../../src/errors');

describe('transições de status do pagamento (PAG-05)', () => {
  test.each([
    ['pending', 'approved'],
    ['pending', 'declined'],
    ['pending', 'cancelled'],
    ['pending', 'expired'],
    ['approved', 'refunded'],
  ])('%s -> %s é permitida', (from, to) => {
    expect(canChangePayment(from, to)).toBe(true);
    expect(() => assertPaymentTransition(from, to)).not.toThrow();
  });

  test.each([
    ['cancelled', 'approved'],
    ['expired', 'approved'],
    ['declined', 'approved'],
    ['approved', 'pending'],
    ['approved', 'approved'],
    ['refunded', 'approved'],
    ['pending', 'refunded'],
  ])('%s -> %s é recusada com 409', (from, to) => {
    expect(canChangePayment(from, to)).toBe(false);
    expect(() => assertPaymentTransition(from, to)).toThrow(ConflictError);
    try {
      assertPaymentTransition(from, to);
    } catch (err) {
      expect(err.status).toBe(409);
      expect(err.code).toBe('invalid_transition');
    }
  });

  test('status desconhecido nunca é permitido', () => {
    expect(canChangePayment('pending', 'pago')).toBe(false);
    expect(canChangePayment('qualquer', 'approved')).toBe(false);
  });

  test('lista os 6 status do banco', () => {
    expect(PAYMENT_STATUSES).toEqual([
      'pending',
      'approved',
      'declined',
      'cancelled',
      'expired',
      'refunded',
    ]);
  });
});

describe('transições de status do pedido', () => {
  test.each([
    ['pending', 'paid'],
    ['pending', 'cancelled'],
    ['paid', 'refunded'],
  ])('%s -> %s é permitida', (from, to) => {
    expect(canChangeOrder(from, to)).toBe(true);
    expect(() => assertOrderTransition(from, to)).not.toThrow();
  });

  test.each([
    ['cancelled', 'paid'],
    ['refunded', 'paid'],
    ['paid', 'pending'],
    ['pending', 'refunded'],
  ])('%s -> %s é recusada com 409', (from, to) => {
    expect(canChangeOrder(from, to)).toBe(false);
    expect(() => assertOrderTransition(from, to)).toThrow(ConflictError);
  });

  test('lista os 4 status do banco', () => {
    expect(ORDER_STATUSES).toEqual(['pending', 'paid', 'cancelled', 'refunded']);
  });
});
