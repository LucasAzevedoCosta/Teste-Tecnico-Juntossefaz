# ADR-014: Evals para avaliar código sugerido por IA

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Decisão do Lucas

## Contexto

Código de IA costuma repetir falhas conhecidas de sistemas de pagamento.

## Decisão

Catálogo de evals (payment_evals.json e architecture_evals.json) rodado antes de aceitar código de IA; eval crítico com falha bloqueia o merge.

## Alternativas descartadas

- Só revisão manual

## Consequências

Mede a qualidade das sugestões e documenta o uso de IA no README.
