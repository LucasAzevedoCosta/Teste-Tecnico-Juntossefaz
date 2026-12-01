# ADR-002: Integrar os dois gateways, com escolha no checkout

- **Status:** aceita
- **Data:** 27/11/2026
- **Origem:** Decisão do Lucas

## Contexto

O desafio aceita Juntos Se Faz ou Pagsmile e lista a integração com ambos como diferencial.

## Decisão

O cliente escolhe no checkout entre Pix via Juntos Se Faz e Pix via Pagsmile. Gateway sem credencial aparece desabilitado.

## Alternativas descartadas

- Só Juntos Se Faz
- Só Pagsmile

## Consequências

Mais trabalho e mais testes, mas cobre o diferencial e justifica a arquitetura com adapters. As credenciais da Pagsmile são o maior risco de prazo.
