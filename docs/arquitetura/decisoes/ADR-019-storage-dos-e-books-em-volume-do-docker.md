# ADR-019: Storage dos e-books em volume do Docker

- **Status:** aceita
- **Data:** 30/11/2026
- **Origem:** Decisão do Lucas

## Contexto

O plano inicial montava a pasta `./storage/private` do computador dentro do container. Assim, os PDFs ficavam fora do Docker e dependiam da máquina de quem roda o projeto. Além disso, o `.dockerignore` exclui `storage/private`, então a imagem não levava os e-books de exemplo.

## Decisão

O banco e o storage ficam dentro do Docker, cada um num volume nomeado: `pgdata` para o Postgres e `ebooks` em `/app/storage/private`. Os PDFs fictícios ficam versionados em `db/seeds/ebooks/` e entram na imagem. O seed copia esses arquivos para `STORAGE_DIR` e pode rodar várias vezes sem problema. O Dockerfile cria a pasta com dono `node`.

## Alternativas descartadas

- Montar a pasta do computador (`./storage/private`): depende da máquina e deixa o volume vazio num clone novo.
- S3 ou MinIO: mais um serviço para configurar, sem ganho para o teste. O S3 fica como caminho de produção no README.

## Consequências

`docker compose up` funciona num clone novo sem nenhum passo manual. `docker compose down -v` apaga banco e e-books, e o seed recria os dois. O mesmo esquema funciona no Render, onde o disco é temporário (ADR-020).
