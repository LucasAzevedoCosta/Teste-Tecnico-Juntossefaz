# Estante Pix

[![CI](https://github.com/LucasAzevedoCosta/Teste-Tecnico-Juntossefaz/actions/workflows/ci.yml/badge.svg)](https://github.com/LucasAzevedoCosta/Teste-Tecnico-Juntossefaz/actions/workflows/ci.yml)

Mini-livraria digital de e-books e guias com **checkout Pix**, integrada a **dois gateways de pagamento**: o staging do **Juntos Se Faz** e o sandbox da **Pagsmile**. O cliente escolhe o gateway no checkout. O projeto tem catálogo, carrinho, cadastro e login, página do Pix com QR Code e status atualizado sozinho, download protegido dos e-books pagos, programa de afiliados com comissão e painel interno com papéis e permissões.

Teste técnico para a vaga de Desenvolvedor(a) Full Stack Júnior (Node.js) da Juntos Se Faz.

> Ambiente de testes: nenhum dinheiro real é cobrado. Não pague o QR Code do sandbox com o app do seu banco.

## Sumário

1. [Objetivo](#objetivo)
2. [Tecnologias](#tecnologias)
3. [Como rodar](#como-rodar)
4. [Variáveis de ambiente](#variáveis-de-ambiente)
5. [Gateways integrados](#gateways-integrados)
6. [Como a integração funciona](#como-a-integração-funciona)
7. [Funcionalidades](#funcionalidades)
8. [Decisões técnicas](#decisões-técnicas)
9. [Segurança](#segurança)
10. [Testes](#testes)
11. [Documentação da API](#documentação-da-api)
12. [Uso de IA](#uso-de-ia)
13. [Aplicação hospedada](#aplicação-hospedada)
14. [Limitações conhecidas e próximos passos](#limitações-conhecidas-e-próximos-passos)

## Objetivo

Mostrar uma integração de pagamento **correta**, e não só funcional. O preço vem sempre do banco. Cada pagamento é aprovado uma única vez, mesmo com webhook, polling e clique duplo ao mesmo tempo. O valor e a moeda são conferidos antes de liberar o produto. O e-book só sai para quem pagou. Tudo isso com código em camadas, testado antes de ser escrito (TDD) e explicável linha a linha.

## Tecnologias

| Área | Escolha |
| --- | --- |
| Back-end | Node.js 20, Express 5, JavaScript (CommonJS) |
| Páginas | EJS no servidor + CSS próprio responsivo + JavaScript só para melhoria progressiva (`public/js`) |
| Banco | PostgreSQL 16 com `pg`, sem ORM; migrations em SQL |
| Validação e segurança | zod, bcrypt, express-session + connect-pg-simple, helmet (CSP), express-rate-limit, CSRF com token próprio |
| Gateways | axios com timeout; adapters no padrão Strategy |
| Outros | qrcode, pino (logs com dados sensíveis mascarados), swagger-ui-express |
| Testes | Jest, Supertest e nock (nenhum teste chama a rede) |
| Infra | Docker e Docker Compose (tudo roda no container), GitHub Actions |

## Como rodar

Requisitos: **Docker** com Docker Compose. Não é preciso ter Node instalado.

```bash
git clone https://github.com/LucasAzevedoCosta/Teste-Tecnico-Juntossefaz.git
cd Teste-Tecnico-Juntossefaz
cp .env.example .env
# no .env, preencha SESSION_SECRET (32+ caracteres):
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"  (ou: openssl rand -hex 32)
# e, se tiver, JSF_API_TOKEN e as credenciais de sandbox da Pagsmile
docker compose up --build
```

Abra **http://localhost:3000**. A primeira subida cria o banco, aplica a migration, roda o seed (12 e-books, 1 inativo, papéis e usuários de teste) e copia os PDFs de exemplo para o volume de e-books.

**Usuários de teste** (senha de todos: `estante-teste-123`):

| E-mail | Perfil |
| --- | --- |
| `cliente@estante.dev` | Cliente |
| `afiliado@estante.dev` | Cliente e afiliado (código `parceiro-teste`, 10%) |
| `admin@estante.dev` | Funcionário com papel `admin` (acessa `/admin/pedidos` e reembolsa) |
| `suporte@estante.dev` | Funcionário com papel `suporte` (vê pedidos, não reembolsa) |

**Para comprar de ponta a ponta:** entre como cliente, adicione um e-book, vá ao pagamento e escolha **Pix via Juntos Se Faz**. Na página do Pix, clique em **Simular pagamento aprovado** (precisa de `PAYMENT_SIMULATION_ENABLED=true`). A página muda sozinha para "Pagamento aprovado", e o e-book aparece em **Meus livros** para baixar.

### Desenvolvimento

Tudo roda no Docker, inclusive testes e `npm install` (ADR-022). O `Makefile` soma o `docker-compose.dev.yml`: código montado com recarga automática e Postgres em `127.0.0.1:5433`.

```bash
make up                    # app com recarga em http://localhost:3000
make test                  # todos os testes (banco estante_test criado sozinho)
make test ARGS=tests/unit  # só unitários
make lint                  # ESLint + Prettier
make install p=<pacote>    # nova dependência
make migrate | make seed | make reset | make shell
```

## Variáveis de ambiente

Validadas com zod na inicialização (`src/config/env.js`): se faltar algo obrigatório, o app não sobe e diz o quê. Nenhum valor real fica no repositório.

| Variável | Obrigatória | Descrição | Exemplo |
| --- | --- | --- | --- |
| `NODE_ENV` | não | `development`, `test` ou `production` (cookie `Secure`, HSTS e `trust proxy` só em produção) | `development` |
| `PORT` | não | Porta HTTP | `3000` |
| `APP_BASE_URL` | não | URL pública; usada no link de afiliado e no `notify_url` da Pagsmile | `http://localhost:3000` |
| `DATABASE_URL` | **sim** | Conexão Postgres (o compose já aponta para o serviço `db`) | `postgres://app:app@localhost:5432/estante` |
| `SESSION_SECRET` | **sim** | Segredo da sessão, 32+ caracteres | (gerar) |
| `STORAGE_DIR` | não | Pasta dos PDFs (volume do Docker) | `storage/private` |
| `AFFILIATE_COOKIE_DAYS` | não | Validade do cookie do link de afiliado | `30` |
| `SEED_TEST_USERS` | não | Cria os usuários de teste no seed. Padrão: sim fora de produção, **não** em produção | |
| `SEED_USERS_PASSWORD` | não | Senha dos usuários de teste; obrigatória (12+ caracteres) se `SEED_TEST_USERS=true` em produção | |
| `PAYMENT_SIMULATION_ENABLED` | não | `true` liga o botão "Simular pagamento" do Juntos Se Faz; independe do `NODE_ENV` (ADR-021) | `false` |
| `JSF_API_URL` | não | Base do gateway Juntos Se Faz | `https://www.juntosefaz.com.br/gateway/api/v1` |
| `JSF_API_TOKEN` | não | Token de staging; vazio = opção desabilitada no checkout | |
| `PAGSMILE_API_URL` | não | Base do sandbox Pagsmile | `https://gateway-test.pagsmile.com` |
| `PAGSMILE_APP_ID` / `PAGSMILE_SECURITY_KEY` | não | Credencial de sandbox (a pública da documentação funciona); vazio = opção desabilitada | |
| `PAGSMILE_WEBHOOK_SECRET` | não | SecretKey do webhook (a credencial pública não tem; testado com chave própria) | |
| `LOG_LEVEL` | não | Nível do log pino | `info` |

## Gateways integrados

O cliente escolhe o gateway no checkout. Um gateway sem credencial aparece desabilitado com o aviso "indisponível no momento", e o outro continua funcionando.

| | Juntos Se Faz | Pagsmile |
| --- | --- | --- |
| Tipo | Staging simulado: **não guarda estado** e não envia webhooks | Sandbox real com consulta e webhook assinado |
| Autenticação | `Authorization: Bearer <token>` | `Authorization: Basic base64(app_id:security_key)` |
| Criar Pix | `POST /payments` com `amount: 39.9` (número) | `POST /trade/pay` com `order_amount: '39.90'` (texto), CPF e `timestamp` |
| QR Code | Gerado pela app a partir do `pix_code` | `qr_code_url` do gateway |
| Confirmação | Botão "Simular pagamento" → `POST /payments/:id/approve` | Webhook IPN assinado + consulta `/trade/query` a cada 15 s |
| Validade | Não informa | `expired` em segundos (7200 no sandbox) |
| Observação | O `GET /payments/:id` só ecoa o id | O sandbox **não simula pagamento**: o Pix fica em `PROCESSING` |

## Como a integração funciona

```mermaid
sequenceDiagram
    autonumber
    participant N as Navegador
    participant A as App
    participant D as PostgreSQL
    participant G as Gateway
    N->>A: POST /checkout (gateway, CPF se Pagsmile)
    A->>D: pedido + itens (preço do banco) + pagamento pending (COMMIT)
    A->>G: cria o Pix (fora da transação)
    G-->>A: id, código Pix, validade
    A->>D: grava o Pix (resposta sem dados pessoais)
    A-->>N: página do Pix (QR + copiar)
    loop a cada 3 s
        N->>A: GET /api/payments/:id
        A->>D: lê o status (vence o Pix se passou da validade)
        A->>G: Pagsmile: /trade/query no máximo a cada 15 s
    end
    G-->>A: webhook assinado (Pagsmile) ou simulação (Juntos Se Faz)
    A->>D: applyResult: trava, confere valor e moeda, evento único, pedido pago, comissão
    A-->>N: aprovado → Meus livros
```

- **O banco é a fonte da verdade (ADR-004).** O Juntos Se Faz não guarda estado. Por isso gravamos o `gateway_payment_id` e o status, e só o nosso banco diz se um pedido está pago. O navegador apenas **lê** o status; nenhuma rota pública muda um pagamento.
- **Um único ponto muda status:** `PaymentService.applyResult`. A simulação, o polling e o webhook passam por ele. Ele trava o pagamento e o pedido (`FOR UPDATE`), só sai de `pending` pelas transições permitidas (`src/domain/paymentStatus.js`) e confere valor e moeda (divergência não aprova e gera alerta no log). Também grava o evento com `event_key` único: o mesmo webhook três vezes muda o pedido uma vez só. Na mesma transação, marca o pedido como pago e cria a comissão do afiliado.
- **Nada de transação aberta durante HTTP:** pedido e pagamento são gravados e confirmados antes de chamar o gateway. Se o gateway falhar, o pagamento fica `pending` sem Pix e a página oferece "Gerar novo Pix".
- **Pix vencido:** passou de `expires_at`, vira `expired`. O pedido continua aberto e o cliente gera outro Pix, em qualquer gateway.
- **Webhook da Pagsmile:** montado com `express.raw` antes do parser de JSON. Confere `Pagsmile-Signature: t=..,v2=..` com o HMAC-SHA256 do **corpo bruto**, comparado com `timingSafeEqual`. Recusa notificações com mais de 5 minutos e responde `200 success`. A janela usa o `timestamp` **do corpo**, porque, pela documentação da Pagsmile, só o corpo é assinado.

## Funcionalidades

- **Catálogo:** busca por título, filtro por formato, paginação e página do produto.
- **Conta:** cadastro e login com sessão no servidor; o carrinho de visitante vai junto para a conta no login.
- **Carrinho:** vários itens, sem duplicar, sempre com o preço atual. Avisa quando um produto saiu do catálogo e recusa e-book já comprado. Funciona sem JavaScript; com JavaScript, só o contador atualiza.
- **Checkout:** escolha do gateway e CPF validado pelos dígitos verificadores (só para a Pagsmile; **nunca gravado**). O clique duplo não cria dois pagamentos.
- **Página do Pix:** QR Code e botão "Copiar código Pix" com plano B (selecionar o texto). Status atualizado a cada 3 s (aguardando, aprovado, recusado, expirado), simulação no Juntos Se Faz, "Gerar novo Pix" e "Pagar com outra forma" para trocar de gateway mesmo com o Pix atual válido.
- **Meus pedidos** (histórico com status do pedido e do último Pix) e **Meus livros**, com download protegido.
- **Afiliados:**
  - o link `?ref=codigo` vale por 30 dias;
  - qualquer cliente ativa o perfil com a mesma conta;
  - a comissão é de 10%, arredondada para baixo, criada só quando o pedido é pago e liberada depois de 7 dias;
  - um painel mostra os totais por status;
  - a autoindicação é ignorada.
- **Área interna:** `/admin/pedidos` exige permissão (`orders:read`); o reembolso exige `orders:refund` e cancela a comissão.
- **API JSON** documentada em `/api-docs` e **health check** em `/api/health`.

## Decisões técnicas

As decisões estão registradas como ADRs (`docs/arquitetura/decisoes/`). As principais:

| Decisão | Por quê |
| --- | --- |
| Monólito Express em camadas: rotas → middlewares → controllers → services → (domain, repositories, gateways) | Um deploy e um banco; regra de negócio testável sem Express, SQL nem HTTP |
| Injeção de dependência num composition root (`src/container.js`) | Services recebem repositories, gateways e uma função `transaction` pelo construtor; nos testes recebem versões falsas |
| Padrão Strategy para gateways, com registro | O `PaymentService` só conhece o contrato; um terceiro gateway é um adapter a mais |
| Dinheiro em centavos inteiros | `0.1 + 0.2` não dá `0.3` em ponto flutuante; a conversão para reais só acontece no adapter |
| SQL puro com `pg`, sem ORM | SQL parametrizado e explicável; migration validada no PostgreSQL 16 |
| Sessão no Postgres com cookie httpOnly, em vez de JWT | Logout de verdade (a sessão é apagada) e nada sensível no navegador |
| Tabela por perfil (`customers`, `affiliates`, `employees`) e RBAC só para funcionários | A mesma pessoa pode comprar, divulgar e trabalhar; o código pergunta pela **permissão**, nunca pelo nome do papel |
| Não guardar CPF | Só a Pagsmile precisa dele; a resposta do gateway é sanitizada antes de ser gravada |
| Simulação por `PAYMENT_SIMULATION_ENABLED`, não por `NODE_ENV` | O deploy roda em produção e ainda precisa simular o staging sem webhook |
| Tudo no Docker, com dois composes | Ambiente igual em qualquer máquina; o `bcrypt` é compilado para Linux |

## Segurança

- **CSP rígida** (`script-src 'self'`, `script-src-attr 'none'`): nenhum script inline. As views escapam tudo com `<%= %>`.
- **Validação:** zod em todo body, query e params, com 422 e mensagem por campo. Limite de 32 KB nos parsers.
- **CSRF:** token por sessão em todo POST, comparado com `timingSafeEqual`. O webhook fica de fora porque tem a assinatura própria.
- **Login:**
  - bcrypt com custo 10;
  - a mesma mensagem e o mesmo tempo de resposta para e-mail inexistente e senha errada;
  - `regenerate()` no login e `destroy()` no logout;
  - 5 tentativas por minuto por IP e e-mail.
- **Rate limit:** geral, no login (5 por minuto por IP e e-mail), no cadastro (20 por hora por IP) e no checkout.
- **IDOR:** toda consulta de dados do cliente filtra pelo dono. O pagamento de outra pessoa devolve 404.
- **Download:** a URL traz só o `productId`. O caminho vem do banco e é conferido dentro de `STORAGE_DIR`, então `../` dá 404. Pedido não pago dá 403.
- **Área interna:** as permissões são lidas do banco a cada requisição, e quem fica inativo ou bloqueado perde o acesso na hora.
- **Logs** com `requestId` e cabeçalhos, senhas, tokens e CPF mascarados. Nenhum stack trace chega ao usuário.
- **Dependências:** `npm audit` de produção sem vulnerabilidades. Há avisos moderados só em ferramentas de desenvolvimento (dependências internas do Jest).

## Testes

```bash
make test                       # 428 testes: unitários e integração (Postgres real, estante_test)
make test ARGS="--coverage"     # 100% em src/domain; ~93% das linhas em src/services
make test ARGS="--randomize"    # ordem aleatória (a CI roda assim)
```

- **Unitários:** domínio (dinheiro, status, CPF, comissão), adapters dos gateways com nock e fixtures, services com dependências falsas, configuração e logger. Um teste com transação falsa prova que o COMMIT acontece antes da chamada HTTP.
- **Integração (Postgres real):**
  - restrições do banco;
  - cadastro e login;
  - carrinho;
  - checkout, inclusive dois POSTs simultâneos;
  - página do Pix e polling;
  - aprovação concorrente e valor divergente;
  - webhook com assinatura, replay e repetição;
  - novo Pix;
  - download com path traversal;
  - afiliados e permissões.
- **Nenhum teste usa a rede.** A suíte roda em ordem aleatória, e a CI aplica as migrations do zero.
- **TDD:** cada funcionalidade tem um commit `test:` com os testes falhando antes do `feat:` (veja `git log`).
- **Teste manual:** [`docs/testes/casos-de-teste.md`](docs/testes/casos-de-teste.md) tem 56 casos para o navegador, o registro da execução de 01/12/2026 (45 executados, nenhuma falha) e a lista completa dos testes automatizados.

## Documentação da API

Com o app rodando: **http://localhost:3000/api-docs** (Swagger UI) e `/api-docs.json`. A especificação fica em [`openapi/openapi.yaml`](openapi/openapi.yaml). Ela cobre as rotas `/api`, o webhook e as rotas que respondem JSON (carrinho, checkout, simulação, novo Pix, download e reembolso), com erros e exemplos do sandbox. Formato de erro padrão:

```json
{ "error": { "code": "validation_error", "message": "Confira os campos destacados.", "fields": { "cpf": "CPF inválido." }, "requestId": "f3c2..." } }
```

## Uso de IA

O uso de IA foi permitido pelo desafio e está registrado em detalhe em [`docs/ia/`](docs/ia/): diário, erros da IA, prompts e PDF da fase de planejamento.

### Ferramentas

- **Claude (chat no claude.ai):** pesquisa sobre a empresa e a documentação dos dois gateways, teste real da Pagsmile no sandbox, arquitetura, modelagem do banco, ADRs, catálogo de evals e backlog de issues.
- **Claude Code (terminal):** implementação com TDD dentro do Docker, testes, revisões, evals e documentação.

### Como usei

O projeto foi conduzido por **TDD com evals**. Para cada issue, a IA escreveu primeiro os testes a partir dos critérios de aceite e dos evals e os rodou para mostrar que falhavam pelo motivo certo (commit `test:`). Só depois veio a implementação mínima (commit `feat:`). Eu revisei cada etapa e decidi os pontos de produto e de arquitetura. Os evals (`evals/`, 79 cenários de falhas comuns em pagamentos e na arquitetura) foram conferidos contra o código ao fim de cada parte, e o resultado está em `evals/results/historico.csv`. No fim, um subagente revisor, que não escreveu o código, fez uma revisão de segurança independente.

### Etapas e trechos assistidos

| Etapa | Trecho | Objetivo |
| --- | --- | --- |
| Pesquisa | Guia do desafio, documentação dos gateways, teste real da Pagsmile | Entender o negócio e os gateways antes de codar |
| Planejamento | Arquitetura, modelagem, 22 ADRs, issues e evals | Decidir antes de implementar |
| Testes | `tests/` inteiro | Transformar critérios de aceite e evals em testes falhando |
| Implementação | `src/`, `scripts/`, `public/`, Docker, CI | Código mínimo para os testes passarem |
| Revisão | Subagente revisor de segurança; evals | Encontrar falhas antes da entrega |

### Decisões minhas

- Livraria digital com os **dois** gateways e escolha no checkout.
- TDD e evals para validar o código gerado por IA.
- Carrinho, afiliados e usuários com perfis; papéis só para funcionários.
- Tudo rodando no Docker; sem deploy público (o projeto roda localmente com um comando).
- Sugestões da IA que aprovei: simulação por variável de ambiente, CSRF com token próprio, migration por script próprio.

### Como validei

- 428 testes automatizados, com 100% de cobertura em `src/domain` e ~93% em `src/services`, rodando em ordem aleatória e sem rede.
- Evals: todos os 79 avaliados e passando (`node evals/run.js resumo`). O ARQ-14 fechou ao trocar as fixtures por respostas reais, e a troca revelou que credencial errada na Pagsmile vem como HTTP 200 com `invalid-signature` (o adapter supunha 401).
- **A revisão independente achou falhas no que já estava marcado como pronto.** Foram 3 altas e 4 médias, nenhuma crítica: webhook reenviado recusado pela janela de tempo, admin com senha pública no seed de produção, Pix expirado sem perguntar ao gateway, sessão criada em toda requisição, polling estourando o rate limit, mesmo e-book em dois pedidos e um possível vazamento no log. Todas foram corrigidas com testes, e os tipos de falha novos viraram evals (PAG-47 a PAG-49 e ARQ-29).
- Teste de fumaça na imagem de produção: cadastro, carrinho, checkout e a recusa real do Juntos Se Faz com token inválido.
- Migration validada no PostgreSQL 16; simulação da CI num container Node 20 limpo.

### Erros da IA que corrigi

Estão todos em [`docs/ia/erros-da-ia.md`](docs/ia/erros-da-ia.md). Alguns exemplos:

- Sugeriu o pacote `csurf`, descontinuado.
- Escreveu uma versão do checkout que segurava a transação aberta durante a chamada ao gateway.
- Escreveu um teste que dependia da ordem de execução, descoberto com `--randomize`.
- Deixou a CSP com `upgrade-insecure-requests` também em `http://localhost`.
- Escreveu uma edição automática que deixou o checkout chamando um método removido; os testes pegaram.

## Aplicação hospedada

**Não há deploy público: decidi entregar o projeto só para rodar localmente.** O ambiente do avaliador sobe com um comando (`docker compose up --build`), usa a mesma imagem de produção e não depende de nada fora do repositório além das credenciais de sandbox no `.env`.

O projeto já está pronto para um deploy, se for preciso no futuro:

- a imagem `prod` roda migrations, seed e o app ao iniciar, com `HEALTHCHECK` e encerramento gracioso;
- `trust proxy` ligado em produção, para o cookie `secure` e o rate limit por IP funcionarem atrás de um proxy HTTPS;
- `GET /api/health` serve de health check;
- a simulação de pagamento é decidida por `PAYMENT_SIMULATION_ENABLED`, e não pelo `NODE_ENV`, para um ambiente de produção conseguir pagar no staging do Juntos Se Faz (ADR-021);
- em produção o seed **não** cria as contas de teste da tabela acima, a menos que `SEED_TEST_USERS=true` com uma `SEED_USERS_PASSWORD` própria.

O plano era o Render (Web Service pelo `Dockerfile` e Render Postgres), registrado no ADR-020, que agora diz por que o deploy ficou de fora.

**Como seria na AWS:**
- o container rodaria no EC2 (ou ECS);
- o PostgreSQL ficaria no RDS;
- os PDFs iriam para um bucket S3 privado, com download por link assinado de curta duração gerado depois de conferir o pedido pago;
- os segredos ficariam no Secrets Manager.

## Limitações conhecidas e próximos passos

- **Pagsmile:** o sandbox não simula pagamento, então o Pix fica em `PROCESSING`. A aprovação pela Pagsmile está coberta pelo webhook e pela consulta, com testes. A credencial pública não tem SecretKey de webhook, por isso o HMAC foi testado com chave própria.
- **Reembolso:** é registrado no sistema (pedido e pagamento `refunded`, comissão cancelada), mas não chama a API de estorno do gateway, porque os sandboxes não movimentam dinheiro.
- **Fixtures dos gateways:** são respostas reais dos dois sandboxes, capturadas em 01/12/2026 por `scripts/capturarFixtures.js`, com dados pessoais mascarados. Só o 429 e o 503 do Juntos Se Faz seguem a documentação, porque não dá para provocá-los sem abusar do staging.
- **Usuário bloqueado:** quem já está logado continua com a sessão até sair (não há tela para bloquear usuários ainda). A área interna confere o status a cada requisição.
- **Usuários de teste:** fora de produção o seed cria contas com a senha do README, inclusive de administrador. Em produção isso fica desligado por padrão (veja a seção "Aplicação hospedada").
- **Com mais tempo:**
  - TypeScript;
  - fila para webhooks;
  - consulta periódica num worker em vez de no polling;
  - repasse de comissões;
  - e-mail de confirmação;
  - testes end-to-end no navegador (Playwright);
  - capas em S3.

## Estrutura

```
src/
  app.js, server.js, container.js   # Express, inicialização, injeção de dependência
  config/ errors/ lib/              # env validado, classes de erro, logger, QR, sanitização
  domain/                           # dinheiro, status, CPF, User/Customer/Affiliate/Employee
  services/                         # regras: auth, carrinho, checkout, pagamento, conta, afiliados, admin
  repositories/                     # SQL parametrizado e transações
  gateways/                         # contrato, adapters Juntos Se Faz e Pagsmile, registro
  middlewares/ controllers/ routes/ validators/ views/ storage/
db/migrations/ db/seeds/            # SQL e dados de exemplo (PDFs e capas gerados)
openapi/openapi.yaml                # documentação da API
tests/unit tests/integration        # Jest
evals/                              # 79 evals e histórico de resultados
docs/                               # arquitetura, ADRs, issues e registro de IA
```
