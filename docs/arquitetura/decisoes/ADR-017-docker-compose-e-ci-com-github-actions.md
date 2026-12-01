# ADR-017: Docker Compose e CI com GitHub Actions

- **Status:** aceita
- **Data:** 29/11/2026
- **Origem:** Sugestão da IA

## Contexto

O avaliador precisa rodar o projeto facilmente; a vaga cita Docker e CI/CD.

## Decisão

docker compose up sobe Postgres, roda migrations e seed e inicia o app; CI roda lint e testes contra Postgres real a cada push.

## Alternativas descartadas

- Instruções manuais de instalação

## Consequências

Ambiente igual em qualquer máquina.
