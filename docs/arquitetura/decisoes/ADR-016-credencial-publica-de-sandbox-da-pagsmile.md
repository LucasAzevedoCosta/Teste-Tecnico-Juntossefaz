# ADR-016: Credencial pública de sandbox da Pagsmile

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Sugestão da IA, validada em teste real

## Contexto

A Pagsmile não tem cadastro aberto; a documentação publica um app_id e uma security key de sandbox.

## Decisão

Usar a credencial pública no ambiente de desenvolvimento, com out_trade_no no formato estante-<uuid>. Teste real em 29/11/2026: criação e consulta de Pix funcionaram.

## Alternativas descartadas

- Pedir conta ao time comercial

## Consequências

Sem SecretKey de webhook: a verificação de assinatura é testada com chave própria em testes unitários; o sandbox não simula pagamento.
