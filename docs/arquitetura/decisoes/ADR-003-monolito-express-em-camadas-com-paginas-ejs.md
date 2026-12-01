# ADR-003: Monólito Express em camadas com páginas EJS

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Sugestão da IA, aprovada pelo Lucas

## Contexto

A vaga pede Node.js, Express e EJS. O site da empresa aparenta ser um monólito Express com páginas geradas no servidor. Prazo de 3 dias úteis.

## Decisão

Um único app com camadas rotas, middlewares, controllers, services, domain, repositories e gateways. Páginas EJS no servidor com melhoria progressiva.

## Alternativas descartadas

- Microsserviços
- SPA (React) + API

## Consequências

Um deploy e um banco; simples de rodar e depurar. Exige disciplina para não colocar regra de negócio em rotas ou controllers.
