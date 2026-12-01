# ADR-009: Carrinho com vários itens

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Decisão do Lucas

## Contexto

O site da empresa tem carrinho; produtos digitais não têm quantidade.

## Decisão

Tabelas cart_items e order_items; preço lido do produto no checkout e congelado em order_items.

## Alternativas descartadas

- Um e-book por pedido

## Consequências

Fluxo mais completo e mais próximo da empresa; mais testes no checkout.
