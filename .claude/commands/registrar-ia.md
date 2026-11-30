---
description: Registra o uso de IA desta sessão em docs/ia/registro.md
argument-hint: [resumo opcional do que foi feito]
---

Adicione uma entrada ao **final** de `docs/ia/registro.md` sobre o trabalho desta sessão, seguindo exatamente o modelo de `docs/ia/README.md`. Contexto extra do Lucas: $ARGUMENTS

Preencha com fatos desta sessão, sem exagerar a participação da IA nem a do Lucas:

- Data e ferramenta ("Claude Code" + modelo, se souber).
- Etapa (planejamento, testes, implementação, revisão, documentação, depuração).
- Issue(s) relacionadas.
- O que o Lucas pediu (resuma em uma ou duas frases).
- O que a IA fez (arquivos criados ou alterados).
- O que o Lucas decidiu, rejeitou ou mudou. Se você não sabe, escreva "a confirmar pelo Lucas".
- Como foi validado: testes que passaram, evals registrados (`node evals/run.js resumo`), revisão manual.
- Erros da IA percebidos nesta sessão; se houver, adicione também em `docs/ia/erros-da-ia.md`.
- Commits relacionados (`git log --oneline -n 10`).

Mostre a entrada ao Lucas antes de salvar e peça confirmação. Não registre segredos, tokens nem dados pessoais.
