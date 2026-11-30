const fs = require('fs');
const os = require('os');
const path = require('path');
const PrivateStorage = require('../../../src/storage/PrivateStorage');

describe('PrivateStorage: arquivos só de dentro de STORAGE_DIR (ARQ-23)', () => {
  let base;
  let outside;

  beforeAll(() => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'estante-storage-'));
    base = path.join(root, 'private');
    fs.mkdirSync(base);
    fs.writeFileSync(path.join(base, 'livro.pdf'), '%PDF-1.4 teste');
    outside = path.join(root, 'segredo.txt');
    fs.writeFileSync(outside, 'não pode sair');
  });

  test('resolve um arquivo que existe dentro da pasta', async () => {
    const storage = new PrivateStorage(base);
    await expect(storage.resolve('livro.pdf')).resolves.toBe(path.join(base, 'livro.pdf'));
  });

  test.each(['../segredo.txt', '../../etc/passwd', '/etc/passwd', 'sub/../../segredo.txt', ''])(
    '%p fica fora da pasta: null',
    async (key) => {
      await expect(new PrivateStorage(base).resolve(key)).resolves.toBeNull();
    },
  );

  test('arquivo que não existe: null', async () => {
    await expect(new PrivateStorage(base).resolve('nao-existe.pdf')).resolves.toBeNull();
  });

  test('aceita STORAGE_DIR relativo (resolvido a partir da pasta do app)', () => {
    const storage = new PrivateStorage('storage/private');
    expect(path.isAbsolute(storage.baseDir)).toBe(true);
  });
});
