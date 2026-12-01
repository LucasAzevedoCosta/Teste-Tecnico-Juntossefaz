#!/usr/bin/env node
// Cria rótulos, marcos e issues no GitHub a partir de docs/issues/issues.json.
// Requer o GitHub CLI (gh) autenticado e ser executado dentro do repositório.
//
//   node docs/issues/criar-issues.js --simular     # mostra o que faria, sem criar nada
//   node docs/issues/criar-issues.js --mostrar REQ-12  # mostra o corpo de uma issue
//   node docs/issues/criar-issues.js               # cria de verdade
//
// Issues de decisão (DEC-*) são criadas e fechadas logo em seguida, como registro.
// Rodar duas vezes cria issues duplicadas: o script para se já existir uma issue
// cujo título comece com "[REQ-01]".

const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DRY = process.argv.includes('--simular');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'issues.json'), 'utf8'));

const LABELS = {
  'tipo: requisito': ['0e8a16', 'Funcionalidade pedida no desafio ou na vaga'],
  'tipo: infra': ['5319e7', 'Repositório, Docker, CI, deploy'],
  'tipo: docs': ['0075ca', 'Documentação'],
  'tipo: testes': ['fbca04', 'Testes, evals e revisão'],
  'tipo: decisão': ['d4c5f9', 'Decisão de arquitetura ou de produto (ADR)'],
  'prioridade: P1': ['b60205', 'Fluxo de ponta a ponta: obrigatório'],
  'prioridade: P2': ['d93f0b', 'Completa requisitos e diferenciais'],
  'prioridade: P3': ['fef2c0', 'Se sobrar tempo'],
  'feito com IA': ['c5def5', 'Tarefa em que a IA ajudou; registrar em docs/ia/registro.md'],
};
const TYPE_LABEL = { feature: 'tipo: requisito', infra: 'tipo: infra', docs: 'tipo: docs', testes: 'tipo: testes', 'decisão': 'tipo: decisão' };

function gh(args, { input } = {}) {
  if (DRY) { console.log(`[simulação] gh ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}`); return ''; }
  return execFileSync('gh', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] }).trim();
}

function body(issue) {
  const lines = [
    `**ID:** ${issue.id} · **Prioridade:** ${issue.prioridade} · **Marco:** ${issue.marco} · **Área:** ${issue.area}`,
    `**Origem:** ${issue.origem}`,
    '',
    issue.descricao,
    '',
    '## Critérios de aceite',
    ...issue.criterios.map((c) => `- [ ] ${c}`),
  ];
  if (issue.evals.length) {
    lines.push('', '## Evals', issue.evals.map((e) => `\`${e}\``).join(' · '),
      '', 'Rode `node evals/run.js ver <ID>` para cada um e registre o resultado antes de fechar a issue.');
  }
  if (issue.depende.length) lines.push('', `## Depende de`, issue.depende.join(', '));
  if (issue.adrs.length) lines.push('', '## Decisões relacionadas', issue.adrs.map((a) => `- ${a} (docs/arquitetura/decisoes/)`).join('\n'));
  if (issue.tipo !== 'decisão') {
    lines.push('', '## Definição de pronto',
      '- [ ] Commit `test:` com os testes falhando antes do `feat:` (TDD)',
      '- [ ] `npm test` e `npm run lint` passando',
      '- [ ] Evals da issue registrados, nenhum crítico falhando',
      '- [ ] Documentação atualizada se a regra, rota ou tabela mudou',
      '- [ ] Uso de IA registrado em `docs/ia/registro.md` (se houve)');
  }
  return lines.join('\n');
}

function main() {
  if (!DRY) {
    try { execFileSync('gh', ['auth', 'status'], { stdio: 'ignore' }); } catch {
      console.error('GitHub CLI não autenticado. Rode "gh auth login" e tente de novo.'); process.exit(1);
    }
    const existing = gh(['issue', 'list', '--state', 'all', '--limit', '200', '--search', '[REQ-01] in:title', '--json', 'title', '-q', '.[].title']);
    if (existing.includes('[REQ-01]')) { console.error('As issues já parecem existir ([REQ-01] encontrada). Nada foi criado.'); process.exit(1); }
  }

  console.log('Rótulos...');
  const areas = [...new Set(data.issues.map((i) => i.area))];
  for (const a of areas) LABELS[`área: ${a}`] = ['ededed', `Área: ${a}`];
  for (const [name, [color, desc]] of Object.entries(LABELS)) {
    gh(['label', 'create', name, '--color', color, '--description', desc, '--force']);
  }

  console.log('Marcos...');
  const current = DRY ? [] : gh(['api', 'repos/{owner}/{repo}/milestones?state=all&per_page=100', '-q', '.[].title']).split('\n');
  for (const m of data.marcos) {
    if (!current.includes(m.titulo)) gh(['api', 'repos/{owner}/{repo}/milestones', '-f', `title=${m.titulo}`, '-f', `description=${m.descricao}`]);
  }

  console.log('Issues...');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'issues-'));
  for (const issue of data.issues) {
    const file = path.join(tmp, `${issue.id}.md`);
    fs.writeFileSync(file, body(issue));
    const labels = [TYPE_LABEL[issue.tipo], `área: ${issue.area}`];
    if (issue.prioridade.startsWith('P')) labels.push(`prioridade: ${issue.prioridade}`);
    const url = gh(['issue', 'create', '--title', `[${issue.id}] ${issue.titulo}`, '--body-file', file,
      '--label', labels.join(','), '--milestone', issue.marco]);
    if (issue.tipo === 'decisão') gh(['issue', 'close', url || issue.id, '--reason', 'completed', '--comment', 'Decisão registrada no ADR correspondente.']);
    console.log(`  ${issue.id} ${DRY ? '' : url}`);
  }
  console.log(`\n${data.issues.length} issues ${DRY ? 'simuladas' : 'criadas'}.`);
}

const show = process.argv.indexOf('--mostrar');
if (show > -1) {
  const issue = data.issues.find((i) => i.id === process.argv[show + 1]);
  if (!issue) { console.error('Issue não encontrada'); process.exit(1); }
  console.log(`# [${issue.id}] ${issue.titulo}\n\n${body(issue)}`);
} else {
  main();
}
