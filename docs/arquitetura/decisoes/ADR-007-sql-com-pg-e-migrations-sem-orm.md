# ADR-007: SQL com pg e migrations, sem ORM

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Sugestão da IA

## Contexto

A vaga pede PostgreSQL e SQL. Regras críticas dependem de UPDATE condicional e restrições do banco.

## Decisão

Driver pg com SQL parametrizado em repositories; migrations em SQL versionadas.

## Alternativas descartadas

- Sequelize
- Prisma

## Consequências

Controle total de transações e restrições; mais SQL escrito à mão.
