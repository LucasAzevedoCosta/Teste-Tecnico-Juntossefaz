# ADR-022: Desenvolvimento inteiro dentro do Docker

- **Status:** aceita
- **Data:** 30/11/2026
- **Origem:** Decisão do Lucas

## Contexto

O plano anterior usava o Docker só para subir o app. Testes, lint e `npm install` rodavam direto no computador. Com isso, o ambiente de desenvolvimento ficava diferente do de produção. Além disso, o `bcrypt` é compilado para o sistema em que é instalado: instalado no macOS, ele não funciona no container Linux.

## Decisão

Tudo roda no Docker, com dois arquivos de compose:

- **`docker-compose.yml`, para o avaliador:** imagem `prod` (só dependências de produção), banco no volume `pgdata` e e-books no volume `ebooks`. Um `docker compose up --build` sobe tudo.
- **`docker-compose.dev.yml`, para desenvolvimento:** soma-se ao anterior e usa a imagem `dev`. O código do computador é montado no container, com recarga automática. O `node_modules` fica num volume próprio, com binários Linux. Os testes usam um banco separado, `estante_test`.

O `Dockerfile` tem os alvos `dev` e `prod`. O `Makefile` encurta os comandos: `make up`, `make test`, `make lint`, `make install p=<pacote>`, `make migrate`, `make seed`, `make reset` e `make shell`.

O Postgres fica exposto só em `127.0.0.1:5433`, para não brigar com um Postgres instalado na máquina.

## Alternativas descartadas

- **Um só compose para avaliador e desenvolvimento:** misturaria código montado e dependências de desenvolvimento no ambiente do avaliador.
- **Node instalado no computador:** ambiente diferente do de produção e problemas com módulos nativos.

## Consequências

- Ambiente igual em qualquer máquina.
- Sem `node_modules` no computador, o editor perde o autocompletar dos pacotes.
- O hook `check-file.js` roda só as checagens por texto, e o ESLint roda pelo `make lint` antes de cada commit.
- A CI (REQ-24) roda os mesmos comandos.
