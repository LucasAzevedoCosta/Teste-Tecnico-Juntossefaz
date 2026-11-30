#!/usr/bin/env node
// Ferramenta de linha de comando para os evals do Estante Pix (sem dependências).
//
//   node evals/run.js listar [--categoria Webhook] [--severidade critica] [--pendentes]
//   node evals/run.js ver PAG-35
//   node evals/run.js registrar PAG-35 passou "Claude" "rejeitou valor divergente"
//   node evals/run.js resumo
//
// Resultado: passou | falhou. Cada registro fica no campo "resultados" do JSON
// e numa linha de evals/results/historico.csv.

const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const FILES = ['payment_evals.json', 'architecture_evals.json'];
const HISTORY = path.join(DIR, 'results', 'historico.csv');

function load() {
  return FILES.map((file) => {
    const full = path.join(DIR, file);
    return { file: full, data: JSON.parse(fs.readFileSync(full, 'utf8')) };
  });
}

function allEvals(sets) {
  return sets.flatMap((s) => s.data.evals.map((e) => ({ ...e, _set: s })));
}

function lastResult(e) {
  return e.resultados.length ? e.resultados[e.resultados.length - 1] : null;
}

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function csvCell(v) {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

const [, , cmd, ...rest] = process.argv;
const sets = load();
const evals = allEvals(sets);

switch (cmd) {
  case 'listar': {
    const cat = arg('categoria');
    const sev = arg('severidade');
    const onlyPending = process.argv.includes('--pendentes');
    const rows = evals.filter((e) =>
      (!cat || e.categoria.toLowerCase() === cat.toLowerCase()) &&
      (!sev || e.severidade === sev) &&
      (!onlyPending || !lastResult(e) || lastResult(e).resultado === 'falhou'));
    for (const e of rows) {
      const last = lastResult(e);
      const status = last ? last.resultado.toUpperCase() : 'PENDENTE';
      console.log(`${e.id.padEnd(7)} ${e.severidade.padEnd(8)} ${status.padEnd(9)} ${e.categoria.padEnd(14)} ${e.titulo}`);
    }
    console.log(`\n${rows.length} eval(s)`);
    break;
  }
  case 'ver': {
    const e = evals.find((x) => x.id === rest[0]);
    if (!e) { console.error(`Eval ${rest[0]} não encontrado`); process.exit(1); }
    const { _set, ...clean } = e;
    console.log(JSON.stringify(clean, null, 2));
    break;
  }
  case 'registrar': {
    const [id, resultado, ferramenta, ...nota] = rest;
    if (!id || !['passou', 'falhou'].includes(resultado) || !ferramenta) {
      console.error('Uso: node evals/run.js registrar <ID> <passou|falhou> <ferramenta> [nota]');
      process.exit(1);
    }
    const e = evals.find((x) => x.id === id);
    if (!e) { console.error(`Eval ${id} não encontrado`); process.exit(1); }
    const entry = { data: new Date().toISOString().slice(0, 10), resultado, ferramenta, nota: nota.join(' ') };
    const target = e._set.data.evals.find((x) => x.id === id);
    target.resultados.push(entry);
    fs.writeFileSync(e._set.file, JSON.stringify(e._set.data, null, 2) + '\n');
    if (!fs.existsSync(HISTORY)) fs.writeFileSync(HISTORY, 'data,eval,severidade,resultado,ferramenta,nota\n');
    fs.appendFileSync(HISTORY, [entry.data, id, e.severidade, resultado, ferramenta, entry.nota].map(csvCell).join(',') + '\n');
    console.log(`${id}: ${resultado} registrado (${ferramenta})`);
    if (resultado === 'falhou' && e.severidade === 'critica') {
      console.log('Atenção: eval crítico falhou. Corrija e faça o teste ligado a ele passar antes do merge.');
    }
    break;
  }
  case 'resumo': {
    const total = evals.length;
    const withResult = evals.filter(lastResult);
    const passed = withResult.filter((e) => lastResult(e).resultado === 'passou').length;
    const failedCritical = withResult.filter((e) => lastResult(e).resultado === 'falhou' && e.severidade === 'critica');
    const firstTry = withResult.filter((e) => e.resultados[0].resultado === 'passou').length;
    console.log(`Evals: ${total} | avaliados: ${withResult.length} | passando agora: ${passed} | pendentes: ${total - withResult.length}`);
    console.log(`Passaram na primeira tentativa: ${firstTry} de ${withResult.length}`);
    const byTool = {};
    for (const e of withResult) for (const r of e.resultados) {
      byTool[r.ferramenta] ??= { passou: 0, falhou: 0 };
      byTool[r.ferramenta][r.resultado] += 1;
    }
    for (const [tool, c] of Object.entries(byTool)) console.log(`  ${tool}: ${c.passou} passou, ${c.falhou} falhou`);
    if (failedCritical.length) {
      console.log(`Críticos falhando: ${failedCritical.map((e) => e.id).join(', ')}`);
      process.exitCode = 1;
    }
    break;
  }
  default:
    console.log('Comandos: listar [--categoria X] [--severidade critica|alta|media] [--pendentes] | ver <ID> | registrar <ID> <passou|falhou> <ferramenta> [nota] | resumo');
}
