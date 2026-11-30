#!/usr/bin/env node
// PreToolUse: impede o Claude de editar arquivos de segredo, PDFs privados,
// o histórico de evals e migrations já aplicadas (ARQ-11).
// Saída 2 = bloqueia a edição e mostra o motivo ao Claude.
const path = require('path');

let raw = '';
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  let input;
  try { input = JSON.parse(raw); } catch { process.exit(0); }
  const file = input?.tool_input?.file_path || '';
  if (!file) process.exit(0);
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const rel = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  const base = path.basename(rel);

  const rules = [
    [/^\.env($|\.)/.test(base) && base !== '.env.example', 'Arquivos .env guardam segredos e não podem ser editados pelo Claude. Edite o .env.example ou peça ao Lucas.'],
    [/\.(pem|key|p12)$/.test(base), 'Arquivos de chave não podem ser editados pelo Claude.'],
    [rel.startsWith('storage/private/'), 'storage/private guarda os PDFs dos e-books; não altere esses arquivos.'],
    [rel === 'evals/results/historico.csv', 'O histórico de evals só muda por "node evals/run.js registrar".'],
    [rel.startsWith('db/migrations/') && process.env.ESTANTE_MIGRATIONS_LOCKED === '1', 'Migrations aplicadas não mudam (ARQ-11). Crie uma nova migration numerada.'],
  ];
  for (const [hit, msg] of rules) {
    if (hit) { process.stderr.write(`Bloqueado: ${rel}. ${msg}\n`); process.exit(2); }
  }
  process.exit(0);
});
