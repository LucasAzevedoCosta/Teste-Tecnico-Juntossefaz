---
description: Roda evals contra o código atual e registra os resultados
argument-hint: <IDs separados por espaço, ou categoria, ex. Webhook>
---

Avalie o código atual do projeto contra os evals **$ARGUMENTS**.

1. Se recebeu uma categoria, liste com `node evals/run.js listar --categoria "$ARGUMENTS"`. Se recebeu IDs, use-os.
2. Para cada eval, rode `node evals/run.js ver <ID>` e leia `cenario`, `falha_comum`, `esperado`, `verificacao` e `teste`.
3. Encontre o código responsável (use busca no repositório) e verifique se ele faz o `esperado` e evita a `falha_comum`. Rode o teste indicado em `teste` se ele existir (`npm test -- <arquivo>`).
4. Decida **passou** ou **falhou** com uma justificativa de uma linha, citando arquivo e linha.
5. Registre: `node evals/run.js registrar <ID> <passou|falhou> "Claude Code" "<justificativa>"`.
6. No fim, rode `node evals/run.js resumo` e mostre uma tabela: ID, resultado, justificativa, correção sugerida.

Seja rigoroso: na dúvida, é **falhou**. Se um eval crítico falhar, diga claramente que o merge está bloqueado e proponha a correção com o teste que a prova (sem aplicar sem o Lucas pedir).
