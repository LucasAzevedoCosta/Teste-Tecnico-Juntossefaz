# ADR-020: Deploy no Render (não executado)

- **Status:** não executada (o deploy ficou fora da entrega)
- **Data:** 30/11/2026 · revista em 01/12/2026
- **Origem:** Decisão do Lucas

> **Atualização de 01/12/2026:** o Lucas decidiu não publicar o projeto. A entrega roda só localmente, com `docker compose up --build` usando a imagem de produção. O que esta decisão preparou continua no código (`trust proxy`, health check, `PAYMENT_SIMULATION_ENABLED`, seed seguro em produção) e serve para qualquer deploy futuro. O README explica o caminho no Render e na AWS.

## Contexto

O deploy é um diferencial do desafio, e o avaliador precisa de um link público para testar. A vaga cita AWS (EC2, S3, RDS), mas montar essa infraestrutura levaria tempo que o teste não justifica.

## Decisão

Publicar no Render:

- **Web Service** construído pelo mesmo `Dockerfile` do ambiente local, com deploy automático a cada push na `main`.
- **Render Postgres** ligado pela `DATABASE_URL` interna.
- Migrations e seed rodando no início do container.
- `GET /api/health` como health check.
- Segredos só nas variáveis de ambiente do painel.
- `app.set('trust proxy', 1)`, porque o app fica atrás do proxy do Render.

O README explica como o projeto rodaria na AWS: EC2 para o container, RDS para o Postgres e S3 privado para os PDFs, com link assinado no download.

## Alternativas descartadas

- **Railway:** parecido, mas o Render tem Postgres gerenciado e deploy por Dockerfile no plano gratuito.
- **AWS (EC2 + RDS + S3):** combina com a vaga, mas custa mais tempo de configuração. Fica explicada no README.

## Consequências

- O plano gratuito hiberna sem uso e o primeiro acesso demora. O README avisa.
- O Postgres gratuito tem validade limitada, o que basta para a avaliação.
- O disco é temporário, então os PDFs vêm da imagem (ADR-019).
- Sem `trust proxy`, o cookie `secure` e o rate limit por IP não funcionam.
