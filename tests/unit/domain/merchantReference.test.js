const { newMerchantReference } = require('../../../src/domain/merchantReference');

describe('merchantReference: nosso id de cada tentativa de pagamento (PAG-36)', () => {
  test('formato estante-<uuid>, com até 64 caracteres', () => {
    const ref = newMerchantReference();
    expect(ref).toMatch(
      /^estante-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(ref.length).toBeLessThanOrEqual(64);
  });

  test('é único em 10 mil gerações (a credencial pública da Pagsmile é compartilhada)', () => {
    const refs = new Set(Array.from({ length: 10_000 }, () => newMerchantReference()));
    expect(refs.size).toBe(10_000);
  });
});
