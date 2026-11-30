# Atalhos de desenvolvimento: tudo roda dentro do Docker (ADR-022).
# Exemplos:
#   make up                       sobe banco + app com recarga em http://localhost:3000
#   make test                     todos os testes
#   make test ARGS=tests/unit     só os unitários
#   make lint                     ESLint + Prettier
#   make install p=express        adiciona um pacote (atualiza package.json e package-lock.json)

DC = docker compose -f docker-compose.yml -f docker-compose.dev.yml
RUN = $(DC) run --rm app

.PHONY: up down build test lint format install migrate seed reset shell logs

up:
	$(DC) up --build

down:
	$(DC) down

build:
	$(DC) build app

test:
	$(RUN) npm test -- $(ARGS)

lint:
	$(RUN) npm run lint

format:
	$(RUN) npm run format

install:
	$(RUN) npm install $(p)

migrate:
	$(RUN) npm run db:migrate

seed:
	$(RUN) npm run db:seed

reset:
	$(RUN) npm run db:reset

shell:
	$(RUN) sh

logs:
	$(DC) logs -f app
