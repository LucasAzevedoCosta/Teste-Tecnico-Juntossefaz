# ADR-011: Usuário base com perfis de cliente, afiliado e funcionário

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Decisão do Lucas

## Contexto

Pessoas diferentes usam o sistema de jeitos diferentes, e a mesma pessoa pode ter mais de um papel.

## Decisão

Tabela users como base e uma tabela por perfil (customers, affiliates, employees) com a mesma chave. No código, User é a classe base e Customer, Affiliate e Employee herdam dela.

## Alternativas descartadas

- Coluna type em users
- Tabelas de usuários separadas sem base comum

## Consequências

Perfis podem coexistir e as chaves estrangeiras ficam precisas.
