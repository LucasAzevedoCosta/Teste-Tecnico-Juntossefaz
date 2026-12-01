# ADR-008: Sessão no servidor com cookie httpOnly

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Sugestão da IA

## Contexto

Nenhum requisito fixa o tipo de login. O login do site da empresa é um formulário comum e nenhum cookie fica visível ao JavaScript.

## Decisão

express-session com connect-pg-simple; cookie httpOnly, sameSite=lax, secure em produção; regenerate() no login.

## Alternativas descartadas

- JWT em cookie
- JWT em localStorage

## Consequências

Logout imediato e menor risco com XSS; precisa da tabela session no Postgres.
