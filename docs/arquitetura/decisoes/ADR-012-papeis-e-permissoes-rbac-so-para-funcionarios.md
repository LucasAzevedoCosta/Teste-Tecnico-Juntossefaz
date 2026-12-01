# ADR-012: Papéis e permissões (RBAC) só para funcionários

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Decisão do Lucas (papéis em funcionários); RBAC sugerido pela IA

## Contexto

A vaga cita melhorias em autenticação e autorização; a área interna precisa de controle de acesso.

## Decisão

Tabelas roles, permissions, role_permissions e employee_roles. O código verifica permissões (ex.: orders:refund), nunca o nome do papel.

## Alternativas descartadas

- Coluna role em users
- Checar role === 'admin' no código

## Consequências

Papéis mudam sem alterar código; permissões lidas do banco a cada requisição interna.
