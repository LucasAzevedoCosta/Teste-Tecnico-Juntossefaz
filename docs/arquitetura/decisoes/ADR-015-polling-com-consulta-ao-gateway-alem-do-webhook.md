# ADR-015: Polling com consulta ao gateway, além do webhook

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Sugestão da IA

## Contexto

O Juntos Se Faz não envia webhooks; em ambiente local o webhook da Pagsmile não chega.

## Decisão

A tela do Pix consulta o status no banco a cada 3 s; para Pagsmile pendente, o service consulta /trade/query no máximo a cada 15 s. O webhook continua implementado.

## Alternativas descartadas

- Só webhook

## Consequências

Funciona localmente e em produção.
