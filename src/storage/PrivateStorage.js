// PDFs dos e-books, fora de public/ (ninguém baixa pela URL direta).
// resolve() só devolve caminhos que ficam DENTRO da pasta, mesmo que file_key venha
// adulterado do banco com "../" (ARQ-23).
const fs = require('fs/promises');
const path = require('path');

class PrivateStorage {
  constructor(baseDir) {
    this.baseDir = path.resolve(baseDir);
  }

  /** Caminho absoluto do arquivo, ou null se ficar fora da pasta ou não existir. */
  async resolve(fileKey) {
    if (typeof fileKey !== 'string' || fileKey.trim() === '') return null;
    const full = path.resolve(this.baseDir, fileKey);
    if (!full.startsWith(this.baseDir + path.sep)) return null;
    try {
      const stat = await fs.stat(full);
      return stat.isFile() ? full : null;
    } catch {
      return null;
    }
  }
}

module.exports = PrivateStorage;
