// Regras de arquitetura verificadas por leitura dos arquivos (ARQ-02 e ARQ-09).
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '../../../src');

function listJs(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listJs(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

describe('camadas', () => {
  test('nenhum service importa express, pg ou axios (ARQ-02)', () => {
    const offenders = listJs(path.join(SRC, 'services')).filter((file) =>
      /require\(['"](express|pg|axios)['"]\)/.test(fs.readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  test('nenhum controller importa repository ou gateway (ARQ-01)', () => {
    const offenders = listJs(path.join(SRC, 'controllers')).filter((file) =>
      /require\([^)]*(repositories|gateways)\//.test(fs.readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  test('o Pool do Postgres só é criado em src/container.js (ARQ-09)', () => {
    const files = listJs(SRC).filter((file) =>
      /new\s+Pool\s*\(/.test(fs.readFileSync(file, 'utf8')),
    );
    expect(files.map((f) => path.relative(SRC, f))).toEqual(['container.js']);
  });
});
