# ADR-004: Banco de dados como fonte da verdade do status

- **Status:** aceita
- **Data:** 27/11/2026
- **Origem:** Sugestão da IA

## Contexto

O gateway Juntos Se Faz em staging não guarda estado nem envia webhooks; o GET de pagamento só ecoa o id.

## Decisão

O status de cada pagamento vive no PostgreSQL. Gateways só informam mudanças, que passam por validação de transição antes de gravar.

## Alternativas descartadas

- Consultar o gateway a cada tela

## Consequências

O sistema funciona mesmo com gateway simulado e o histórico fica auditável em payment_events.
