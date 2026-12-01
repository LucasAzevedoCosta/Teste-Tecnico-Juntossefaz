# ADR-006: Dinheiro em centavos inteiros

- **Status:** aceita
- **Data:** 27/11/2026
- **Origem:** Sugestão da IA

## Contexto

Ponto flutuante gera erros de arredondamento (0,1 + 0,2).

## Decisão

Todo valor é INTEGER em centavos no banco e no código; a conversão para reais acontece só no adapter do gateway. Comissões usam pontos-base e arredondam para baixo.

## Alternativas descartadas

- NUMERIC em reais
- float

## Consequências

Nenhum erro de arredondamento; exige atenção na conversão (Pagsmile espera texto, Juntos Se Faz espera número).
