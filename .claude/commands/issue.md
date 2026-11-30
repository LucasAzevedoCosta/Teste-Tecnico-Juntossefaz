---
description: Mostra uma issue do backlog e propõe o plano de implementação
argument-hint: <ID da issue, ex. REQ-07>
---

1. Leia a issue **$ARGUMENTS** em `docs/issues/issues.json` e mostre: título, tipo, prioridade, marco, descrição, critérios de aceite, evals, dependências e decisões (ADRs) ligadas.
2. Confira se as dependências já estão prontas (procure no código e no `git log`). Se não estiverem, avise e sugira por qual começar.
3. Leia as seções relevantes de `docs/arquitetura/arquitetura.md` e `docs/arquitetura/modelagem-banco.md`.
4. Proponha um plano curto: testes a escrever (com os evals que cada um cobre), arquivos a criar ou alterar por camada, e a ordem dos commits (`test:` → `feat:`).
5. Pergunte ao Lucas se pode começar com `/tdd $ARGUMENTS`. Não escreva código antes da resposta.
