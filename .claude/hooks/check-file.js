#!/usr/bin/env node
// PostToolUse: depois de cada edição em .js, roda o ESLint no arquivo e procura
// padrões proibidos pelas regras de ouro do CLAUDE.md. Problemas voltam ao Claude
// (saída 2) para ele corrigir; a edição em si não é desfeita.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

let raw = '';
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  let input;
  try { input = JSON.parse(raw); } catch { process.exit(0); }
  const file = input?.tool_input?.file_path || '';
  if (!file.endsWith('.js') && !file.endsWith('.ejs')) process.exit(0);
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const abs = path.resolve(root, file);
  const rel = path.relative(root, abs).split(path.sep).join('/');
  if (!fs.existsSync(abs)) process.exit(0);
  const src = fs.readFileSync(abs, 'utf8');
  const problems = [];

  if (rel.startsWith('src/services/') && /require\(['"](express|pg|axios)['"]\)/.test(src)) {
    problems.push('Service importando express, pg ou axios: receba dependências pelo construtor (ARQ-02).');
  }
  if (rel.startsWith('src/') && /\b(parseFloat|toFixed)\s*\(/.test(src) && /amount|price|cents|valor/i.test(src)) {
    problems.push('Possível dinheiro em ponto flutuante: use centavos inteiros (PAG-01).');
  }
  if (rel.startsWith('src/') && /(query|execute)\s*\(\s*`[^`]*\$\{/.test(src)) {
    problems.push('SQL montado com template string: use parâmetros $1, $2 (PAG-26).');
  }
  if (rel.startsWith('src/') && /new\s+Pool\s*\(/.test(src) && rel !== 'src/container.js') {
    problems.push('new Pool fora de src/container.js (ARQ-09).');
  }
  if (rel.endsWith('.ejs') && /<script(?![^>]*\bsrc=)[^>]*>/i.test(src)) {
    problems.push('Script inline em EJS: a CSP bloqueia; mova para public/js (ARQ-07).');
  }
  if (rel.endsWith('.ejs') && /<%-(?!\s*include\b)/.test(src)) {
    problems.push('Uso de <%- %> em EJS: para dados do usuário use <%= %> (PAG-27). Ignore se for HTML confiável.');
  }

  const eslint = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'eslint.cmd' : 'eslint');
  if (file.endsWith('.js') && fs.existsSync(eslint)) {
    const r = spawnSync(eslint, ['--fix', abs], { encoding: 'utf8', shell: process.platform === 'win32' });
    if (r.status !== 0) problems.push(`ESLint:\n${(r.stdout || '') + (r.stderr || '')}`.trim());
  }

  if (problems.length) {
    process.stderr.write(`Verificação de ${rel}:\n- ${problems.join('\n- ')}\n`);
    process.exit(2);
  }
  process.exit(0);
});
