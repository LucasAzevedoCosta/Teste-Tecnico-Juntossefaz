# Issues

O backlog do projeto: cada requisito do desafio e da vaga vira uma issue com critérios de aceite, evals e dependências, e cada decisão já tomada vira uma issue fechada ligada ao seu ADR.

| Arquivo | Para quê |
| --- | --- |
| `issues.md` | Leitura: visão por dia, rastreabilidade dos requisitos e todas as issues |
| `issues.json` | Fonte única dos dados (usada pelo script e pelo comando `/issue` do Claude Code) |
| `criar-issues.js` | Cria rótulos, marcos e issues no GitHub com o `gh` |

## Criar no GitHub

Pré-requisitos: [GitHub CLI](https://cli.github.com/) instalado, `gh auth login` feito e o terminal dentro do repositório.

```bash
node docs/issues/criar-issues.js --mostrar REQ-12   # ver como uma issue vai ficar
node docs/issues/criar-issues.js --simular          # listar os comandos, sem criar nada
node docs/issues/criar-issues.js                    # criar de verdade
```

O script cria os rótulos (tipo, prioridade, área), os marcos "Dia 1", "Dia 2", "Dia 3" e "Decisões", as 29 issues de trabalho e as 22 de decisão (já fechadas). Ele para se encontrar uma issue "[REQ-01]", para não duplicar.

## Como trabalhar uma issue

1. Escolha a próxima issue do marco atual cujas dependências estejam prontas (no Claude Code: `/issue REQ-07`).
2. Crie um branch `feat/REQ-07-adapter-pagsmile`.
3. `/tdd REQ-07`: testes primeiro (commit `test:`), implementação depois (commit `feat:`).
4. `/eval` nos evals listados na issue; `/revisar`; `/registrar-ia`.
5. Pull request com `Closes #<número>` e a definição de pronto marcada.

## Mudou um requisito ou surgiu uma decisão nova?

Edite `issues.json` (e rode o script de novo só para a issue nova, criando-a à mão com `gh issue create` ou pelo site). Decisão nova: escreva um ADR em `docs/arquitetura/decisoes/` e abra uma issue com o rótulo `tipo: decisão`.
