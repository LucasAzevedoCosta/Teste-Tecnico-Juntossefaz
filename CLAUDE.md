# CLAUDE.md — Estante Pix

Este arquivo dá ao Claude Code o contexto do projeto. Leia-o inteiro antes de qualquer tarefa. Os detalhes ficam em `docs/arquitetura/`; aqui estão as regras que valem sempre.

## O projeto

- **O que é:** mini-livraria digital de e-books com checkout Pix, integrada a dois gateways de pagamento (Juntos Se Faz e Pagsmile), com carrinho, programa de afiliados e painel interno com papéis.
- **Para quê:** teste técnico da vaga Desenvolvedor(a) Full Stack Júnior (Node.js) da Juntos Se Faz. Instruções oficiais: https://github.com/juntossefaz/testevagajunior
- **Autor:** Lucas. **Prazo:** 3 dias úteis a partir do e-mail da segunda etapa. Entrega = link do repositório em resposta ao e-mail (sem deploy público, decisão do Lucas em 01/12/2026).
- **Critérios de avaliação:** funcionalidade 25%, integração com gateway 25%, organização e qualidade do código 20%, segurança e validação 10%, criatividade e UX 10%, documentação 10%.
- **Regras do desafio:** repositório novo e independente (sem fork); nunca subir credenciais; `.env.example` obrigatório; só sandbox/staging, sem dinheiro real; uso de IA permitido, mas o README precisa dizer quais ferramentas, em quais etapas, quais trechos, com que objetivo e como o código foi validado. O Lucas precisa conseguir explicar cada linha na entrevista.

## Regras de ouro (nunca quebre)

1. **TDD:** para cada funcionalidade, escreva primeiro os testes, confirme que falham e faça um commit `test:`; só depois implemente (`feat:`). Nunca junte teste e implementação no mesmo commit.
2. **Dinheiro em centavos inteiros** (`INTEGER`, `amountCents`). Conversão para reais só dentro do adapter do gateway. Nunca `float` para dinheiro.
3. **Preço sempre do banco.** Ignore qualquer valor enviado pelo navegador.
4. **O banco é a fonte da verdade do status.** Status só muda por consulta ao gateway, webhook verificado ou simulação (só com `PAYMENT_SIMULATION_ENABLED=true`), e só por transições permitidas (`src/domain/paymentStatus.js`).
5. **Aprovar pagamento só se** `status = 'pending'` **e** valor e moeda baterem com o pagamento, numa única transação que também marca o pedido como `paid` e cria a comissão.
6. **Nunca segure uma transação aberta durante uma chamada HTTP** ao gateway.
7. **Services não conhecem Express, SQL ou axios.** Dependências chegam pelo construtor (`src/container.js`).
8. **SQL sempre parametrizado** (`$1`, `$2`). Nada de concatenar texto em consulta.
9. **Segredos só no `.env`** (fora do Git). Nunca leia, imprima, registre em log ou commite `.env`, tokens ou chaves.
10. **Rotas internas exigem permissão** (`requirePermission('recurso:acao')`), nunca checagem por nome de papel.
11. **Toda consulta de dados do cliente filtra pelo dono** (`user_id` da sessão).
12. **Rode os evals da área** antes de considerar uma tarefa pronta e registre o uso de IA em `docs/ia/registro.md`.

## Stack

Node.js 20 (no container) · Express · EJS (páginas no servidor, melhoria progressiva) · PostgreSQL 16 com `pg` (sem ORM) · zod · bcrypt · express-session + connect-pg-simple · helmet · express-rate-limit · axios · qrcode · pino · Jest + Supertest + nock · Docker + Docker Compose · GitHub Actions. JavaScript CommonJS (`require`/`module.exports`).

Antes de adicionar uma dependência, confira no npm se ela existe, é mantida e não está descontinuada (ex.: `csurf` foi descontinuado; use `csrf-csrf` ou token próprio). Eval ARQ-26.

## Comandos

**Tudo roda dentro do Docker** (ADR-022): não há Node nem `node_modules` no computador. O `Makefile` soma `docker-compose.dev.yml` ao `docker-compose.yml`.

```bash
make up                           # banco + app com recarga automática em http://localhost:3000 (precisa do .env)
make test                         # todos os testes (unitários e integração, banco estante_test)
make test ARGS=tests/unit         # só unitários
make test ARGS=--coverage         # cobertura (meta: 80% em src/domain e src/services)
make lint                         # ESLint + Prettier
make install p=<pacote>           # adiciona dependência (use p="-D <pacote>" para desenvolvimento)
make migrate | make seed | make reset
make shell                        # terminal dentro do container
docker compose up --build         # ambiente do avaliador (imagem prod), sem o arquivo de desenvolvimento
node evals/run.js listar --categoria Webhook   # o run.js não tem dependências e roda fora do Docker
node evals/run.js registrar PAG-07 passou Claude "nota"
node evals/run.js resumo
```

O Postgres de desenvolvimento fica em `127.0.0.1:5433` (só para clientes SQL); dentro do Docker o host é `db`.

## Arquitetura

Monólito Express em camadas. Cada camada só chama a de baixo:

```
rotas -> middlewares -> controllers -> services -> (domain, repositories, gateways, storage)
```

| Camada | Faz | Não faz |
| --- | --- | --- |
| `src/routes/` | Liga URL a middlewares e controller | Regra de negócio |
| `src/middlewares/` | Sessão, login, permissão, CSRF, rate limit, validação | Alterar dados |
| `src/controllers/` | Lê `req`, valida com zod, chama um service, responde HTML ou JSON (`res.format`) | SQL, chamada a gateway |
| `src/services/` | Todas as regras de negócio | Conhecer `req`/`res`/SQL/HTTP |
| `src/domain/` | `User`, `Customer`, `Affiliate`, `Employee`, transições de status, dinheiro | Acessar banco ou rede |
| `src/repositories/` | SQL parametrizado e transações (`withTransaction`) | Regra de negócio |
| `src/gateways/` | Adapters Juntos Se Faz e Pagsmile atrás do contrato `PaymentGateway` | Ler ou gravar no banco |

Ordem dos middlewares em `src/app.js` (faz parte da segurança): helmet/CSP → static → **webhook com `express.raw` antes do parser JSON** → `express.json`/`urlencoded` (limite 32 KB) → sessão → rate limit → CSRF (exceto webhook) → affiliateRef → locals → rotas → notFound → errorHandler.

JavaScript do navegador só em `public/js` (CSP `script-src 'self'`, nada inline). Respostas de pagamento, conta e admin com `Cache-Control: no-store`.

Detalhes, diagramas e código de exemplo: `docs/arquitetura/arquitetura.md`. Decisões: `docs/arquitetura/decisoes/`.

## Banco de dados

15 tabelas (+ `session`). Migration: `db/migrations/001_initial.sql` (validada em PostgreSQL 16). Nunca edite uma migration já aplicada; crie `002_...sql`.

- **Pessoas:** `users` é a base; perfis `customers`, `affiliates`, `employees` usam a mesma chave (`user_id`) e podem coexistir. Funcionários têm `roles` → `permissions` (RBAC) via `employee_roles` e `role_permissions`.
- **Compras:** `cart_items` (sem preço) → checkout cria `orders` + `order_items` (preço e título congelados) → `payments` (tentativas; no máximo **uma `pending` por pedido**, índice parcial) → `payment_events` (`event_key` único = idempotência).
- **Afiliados:** `orders.affiliate_id` (sem autoindicação, `CHECK`); `affiliate_commissions` criada só quando o pedido é pago, uma por pedido, `amount_cents = base * bps / 10000` arredondado para baixo, disponível após 7 dias, cancelada por reembolso.
- **Status:** pagamento `pending → approved | declined | cancelled | expired`, `approved → refunded`. Pedido `pending → paid | cancelled`, `paid → refunded`. Pix vencido deixa o pedido `pending` e permite novo pagamento, em qualquer gateway.
- **Não guardamos CPF** nem dados bancários; respostas de gateway são sanitizadas antes de ir para `gateway_response`.

Dicionário de dados, consultas validadas e testes do banco: `docs/arquitetura/modelagem-banco.md`.

## Gateways de pagamento

| | Juntos Se Faz | Pagsmile |
| --- | --- | --- |
| Base URL | `https://www.juntosefaz.com.br/gateway/api/v1` | `https://gateway-test.pagsmile.com` |
| Autenticação | `Authorization: Bearer $JSF_API_TOKEN` | `Authorization: Basic base64(app_id:security_key)` |
| Criar Pix | `POST /payments` `{ amount: 39.9 (número), currency, reference, method: 'pix' }` → `201 { id, status: 'pending', pix_code }` | `POST /trade/pay` com `out_trade_no` (`estante-<uuid>`), `order_amount: '39.90'` (texto), `timestamp 'yyyy-MM-dd HH:mm:ss'`, `customer.identify` (CPF) |
| Consultar | Não guarda estado: o GET só ecoa o id | `POST /trade/query` (`order_amount` volta como **número**) |
| Confirmar | `POST /payments/:id/approve` (botão "Simular pagamento", só com `PAYMENT_SIMULATION_ENABLED=true`) | Webhook IPN com `Pagsmile-Signature: t=..,v2=..` (HMAC-SHA256 do corpo bruto); responder `200 success` |
| Validade | Não informa | `expired` em segundos (7200 no sandbox); servidor em UTC |
| Erros | 400, 401 `invalid_token`, 404, 413, 422 `invalid_amount`, 429, 500, 503 | 400 `40002` (ex.: `duplicate-out_trade_no`) |
| Limites | 120 req/min por IP, corpo até 32 KB | mínimo R$ 0,10 |

Status internos: `PROCESSING`→`pending`, `SUCCESS`→`approved`, `CANCEL`→`cancelled`, `REFUNDED`→`refunded`; JSF `approved|confirmed|captured`→`approved`, `declined|failed`→`declined`. Desconhecido mantém `pending` e loga aviso.

Fatos do teste real (29/11/2026): a credencial pública de sandbox da Pagsmile funciona (criação e consulta); o checkout de testes **não simula pagamento** (fica em `PROCESSING`); o QR do sandbox não deve ser pago com app de banco. A credencial pública **não tem SecretKey de webhook**: teste o HMAC com chave própria em testes unitários. Em testes automatizados, os gateways são **sempre** mockados com `nock`, usando fixtures copiadas das respostas reais (`tests/fixtures/`).

Polling: o navegador consulta `GET /api/payments/:id` a cada 3 s (lê o banco); para Pagsmile pendente o service consulta `/trade/query` no máximo a cada 15 s por pagamento.

## Segurança (checklist)

CSP rígida e EJS com `<%= %>` · zod em todo body/query/params · CSRF em formulários · sessão com cookie `httpOnly`, `sameSite=lax`, `secure` em produção, `regenerate()` no login, `destroy()` no logout · bcrypt (custo 10–12) e mensagem única "e-mail ou senha inválidos" · rate limit geral, no login e no checkout · download só pela rota que confere pedido pago, caminho vindo de `products.file_key` resolvido dentro de `STORAGE_DIR` · errorHandler sem stack trace em produção · logs `pino` com `requestId` e campos sensíveis mascarados · rota de simulação só existe com `PAYMENT_SIMULATION_ENABLED=true` (padrão `false`, decidida pela variável e nunca pelo `NODE_ENV`; ADR-021).

## Fluxo de trabalho com o Claude Code

1. **Escolha uma issue** em `docs/issues/issues.md` (ou `/issue <id>`).
2. **Testes primeiro** (`/tdd <issue>`): escreva a bateria de testes a partir dos critérios de aceite e dos evals da issue; rode e confirme que falham; commit `test: ...`.
3. **Implemente** o mínimo para passar; rode `make test` e `make lint`; commit `feat: ...`. Depois `refactor:` se precisar.
4. **Evals** (`/eval <categoria>`): rode os evals listados na issue e registre o resultado. Eval crítico falhando bloqueia o merge.
5. **Revisão** (`/revisar`): revisão de segurança e arquitetura do diff.
6. **Registro de IA** (`/registrar-ia`): adicione uma entrada em `docs/ia/registro.md` dizendo o que foi pedido, o que a IA fez, o que o Lucas decidiu ou mudou e como foi validado.
7. **Documentação:** se a mudança altera regra, rota, tabela ou decisão, atualize `docs/arquitetura/` e o `openapi/openapi.yaml` no mesmo commit; decisão nova vira ADR.

Ao trabalhar, explique o que está fazendo em português simples: o Lucas precisa entender e defender cada trecho na entrevista. Prefira código simples e legível a código esperto.

## Convenções

- Código, nomes de variáveis, tabelas e colunas em **inglês**; textos de tela, mensagens de erro ao usuário, commits e documentação em **português**.
- Arquivos: classes em PascalCase (`PaymentService.js`), demais em camelCase (`paymentStatus.js`); rotas em português na URL (`/meus-pedidos`).
- Commits no padrão Conventional Commits em português: `test:`, `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`, `ci:`. Mensagem diz o porquê; commits pequenos.
- Branches: `main` protegida; trabalho em `feat/<issue>-<resumo>`; merge por pull request com CI verde.
- Erros: lance `ValidationError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `GatewayError`; nunca `res.status(500).send(err.message)`.
- Testes: `tests/unit/**` e `tests/integration/**`, nome descreve o comportamento e cita o eval quando houver (`'não libera pedido com valor divergente (PAG-35)'`).

## Plano de execução

| Dia | Entrega | Issues |
| --- | --- | --- |
| 1 | Repositório, Docker, migration e seed, config validada, domain (status, dinheiro), adapters dos dois gateways com testes, catálogo | Marco "Dia 1" |
| 2 | Cadastro e login, carrinho, checkout com escolha de gateway, página do Pix com polling e simulação, meus pedidos e meus livros, segurança | Marco "Dia 2" |
| 3 | Webhook Pagsmile, afiliados, admin com permissão, Swagger, CI, README completo, revisão de evals (deploy fora da entrega) | Marco "Dia 3" |

P1 (fluxo de ponta a ponta) vem antes de qualquer P2/P3. Se o tempo apertar, o painel do afiliado e o admin ficam por último; as tabelas já existem.

## Documentos de referência

| Arquivo | Conteúdo |
| --- | --- |
| `docs/guia-do-desafio.md` | Pesquisa da empresa, vaga, gateways, plano e uso de IA |
| `docs/arquitetura/arquitetura.md` | Arquitetura completa com diagramas (também em PDF) |
| `docs/arquitetura/modelagem-banco.md` | Modelo de dados, consultas, testes do banco |
| `docs/arquitetura/decisoes/` | 22 ADRs (contexto, decisão, alternativas) |
| `docs/issues/issues.md` | Requisitos e decisões como issues, com critérios de aceite e evals |
| `evals/` | 79 evals (pagamento e arquitetura) e o script `run.js` |
| `docs/ia/` | Registro do uso de IA (obrigatório no desafio) |
| `docs/testes/casos-de-teste.md` | 56 casos de teste manuais, registro da execução e inventário dos testes automatizados |

## Infraestrutura e deploy

- Desenvolvimento inteiro no Docker: `docker-compose.yml` (avaliador, imagem `prod`) + `docker-compose.dev.yml` (imagem `dev`, código montado, `node_modules` em volume), atalhos no `Makefile` (ADR-022).
- Banco e e-books ficam em volumes do Docker (`pgdata` e `ebooks`); os PDFs de exemplo vêm de `db/seeds/ebooks/` e o seed copia para `STORAGE_DIR` (ADR-019).
- Sem deploy público (decisão do Lucas, 01/12/2026): a entrega roda localmente com a imagem `prod`. O caminho no Render (Web Service pelo Dockerfile, Render Postgres, `trust proxy`, health check em `/api/health`) e na AWS fica só explicado no README (ADR-020, não executado).

## Perguntas em aberto

- Taxa real de comissão de afiliados (usamos 10% como suposição).
- Credenciais próprias da Pagsmile (usamos a credencial pública de sandbox).
