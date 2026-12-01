const { sanitizeGatewayResponse } = require('../../../src/lib/sanitize');

describe('sanitizeGatewayResponse (PAG-30, ADR-018)', () => {
  test('remove CPF, documento, e-mail e dados bancários em qualquer nível', () => {
    const result = sanitizeGatewayResponse({
      trade_no: 'T1',
      trade_status: 'SUCCESS',
      cpf: '11032341882',
      email: 'ana@exemplo.com',
      customer: {
        name: 'Ana',
        identify: { type: 'CPF', number: '11032341882' },
        document: '11032341882',
      },
      payer: { bank_account: '12345-6', agency: '0001', pix_key: 'ana@exemplo.com' },
      items: [{ buyer_email: 'b@x.com', amount: 1 }],
    });

    const text = JSON.stringify(result);
    expect(text).not.toContain('11032341882');
    expect(text).not.toContain('ana@exemplo.com');
    expect(text).not.toContain('12345-6');
    expect(text).not.toContain('b@x.com');
    expect(result.trade_no).toBe('T1');
    expect(result.trade_status).toBe('SUCCESS');
    expect(result.items[0].amount).toBe(1);
  });

  test('remove o bloco customer real do /trade/query (identification e username)', () => {
    const query = require('../../fixtures/pagsmile/trade-query-200.json');
    const real = {
      ...query,
      customer: {
        identification: { number: '11032341882', type: 'CPF' },
        username: 'Maria da Silva',
        buyer_id: 'u1',
      },
    };
    const text = JSON.stringify(sanitizeGatewayResponse(real));
    expect(text).not.toContain('11032341882');
    expect(text).not.toContain('Maria da Silva');
    expect(text).toContain(query.trade_no);
  });

  test('não altera o objeto original', () => {
    const original = { cpf: '11032341882' };
    sanitizeGatewayResponse(original);
    expect(original.cpf).toBe('11032341882');
  });

  test('aceita null e valores simples', () => {
    expect(sanitizeGatewayResponse(null)).toBeNull();
    expect(sanitizeGatewayResponse('texto')).toBe('texto');
  });
});
