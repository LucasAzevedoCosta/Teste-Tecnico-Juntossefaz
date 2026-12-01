# ADR-005: Padrão Strategy para gateways, com registro

- **Status:** aceita
- **Data:** 27/11/2026
- **Origem:** Sugestão da IA

## Contexto

Dois gateways com autenticação, formatos de valor e status diferentes.

## Decisão

Contrato PaymentGateway implementado por JuntosSeFazGateway e PagsmileGateway; um registro escolhe o adapter pelo nome. Services só conhecem o contrato.

## Alternativas descartadas

- if/else por gateway espalhado no código

## Consequências

Somar um terceiro gateway é um novo arquivo e uma linha. Bom exemplo de SOLID para a entrevista.
