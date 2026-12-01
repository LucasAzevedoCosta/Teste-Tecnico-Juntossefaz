# ADR-018: Não guardar CPF nem dados bancários

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Sugestão da IA

## Contexto

A Pagsmile exige CPF na criação do Pix; a LGPD pede minimizar dados pessoais.

## Decisão

CPF validado no checkout e enviado ao gateway, sem coluna no banco; respostas do gateway são sanitizadas antes de gravar.

## Alternativas descartadas

- Guardar CPF no cadastro

## Consequências

Menos risco e menos obrigação legal; o cliente digita o CPF a cada compra.
