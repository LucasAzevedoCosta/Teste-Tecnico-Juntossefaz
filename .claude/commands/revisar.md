---
description: Revisão de segurança e arquitetura das mudanças atuais
argument-hint: [branch ou commit de base, padrão main]
---

Base da comparação: **$ARGUMENTS** (se vazio, use `main`). Revise as mudanças com `git diff <base>...HEAD` e `git status`. Use o subagente `revisor-seguranca` se o diff for grande.

Verifique, citando arquivo e linha:

1. **Regras de ouro do CLAUDE.md** (as 12), uma por uma.
2. **Camadas:** regra de negócio só em services; services sem express/pg/axios; controllers sem SQL.
3. **Segurança:** validação zod no servidor, SQL parametrizado, filtro por dono, permissão nas rotas internas, CSRF, cookies, CSP sem inline, sem segredo em código ou log, sem stack trace exposto.
4. **Pagamentos:** centavos, preço do banco, transição de status, aprovação condicional com valor, idempotência de webhook, transação fechada antes da chamada HTTP.
5. **Testes:** cada mudança de comportamento tem teste; o histórico tem `test:` antes de `feat:`.
6. **Documentação:** rotas, tabelas ou regras mudaram? `docs/arquitetura/`, `openapi/openapi.yaml` e ADRs estão atualizados?
7. **Evals relacionados:** liste os IDs que essa mudança toca e sugira rodar `/eval`.

Responda com uma tabela (severidade, arquivo:linha, problema, correção) ordenada da mais grave para a menos grave, e termine com "aprovado" ou "precisa de ajustes". Não altere arquivos nesta revisão.
