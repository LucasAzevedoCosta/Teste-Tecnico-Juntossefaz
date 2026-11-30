---
description: Implementa uma issue com TDD (testes primeiro, depois código)
argument-hint: <ID da issue, ex. REQ-07, ou descrição da funcionalidade>
---

Implemente **$ARGUMENTS** seguindo TDD, exatamente nesta ordem. Explique cada passo em português simples para o Lucas.

1. **Entender:** leia a issue em `docs/issues/issues.json` (se for um ID), os critérios de aceite, os evals listados nela (`node evals/run.js ver <ID>`) e as partes relevantes de `docs/arquitetura/`. Liste os comportamentos esperados e os casos de borda antes de escrever código.
2. **Testes primeiro:** escreva a bateria de testes (unitários em `tests/unit/`, integração em `tests/integration/`) cobrindo critérios de aceite e evals. Nome do teste descreve o comportamento e cita o eval (ex.: `'não libera pedido com valor divergente (PAG-35)'`). Gateways sempre mockados com `nock` e fixtures de `tests/fixtures/`.
3. **Vermelho:** rode `npm test` e mostre que os testes novos falham pelo motivo certo (não por erro de sintaxe ou import).
4. **Commit dos testes:** `git add` só dos testes e `git commit -m "test: <comportamento>"`. Não inclua código de produção neste commit.
5. **Verde:** implemente o mínimo para os testes passarem, respeitando as camadas do CLAUDE.md. Rode `npm test` e `npm run lint`.
6. **Commit da implementação:** `git commit -m "feat: <funcionalidade>"`.
7. **Refatorar** (se necessário) com os testes verdes; commit `refactor:`.
8. **Evals:** rode `/eval` nos IDs da issue e registre os resultados.
9. **Resumo:** diga o que foi feito, quais testes cobrem o quê e o que o Lucas deve revisar com atenção. Lembre de rodar `/registrar-ia`.

Não pule o passo 3 nem junte os commits 4 e 6: o histórico do Git é a prova do TDD.
