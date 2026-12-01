# Backlog do Estante Pix: requisitos e decisões

Atualizado em 30/11/2026. Fonte única: `issues.json`. Para criar tudo no GitHub: `node docs/issues/criar-issues.js --simular` e depois sem `--simular`.

**29 issues de trabalho** em 3 marcos e **22 decisões** já tomadas. Toda issue de trabalho segue a definição de pronto: commit `test:` antes do `feat:`, testes e lint passando, evals registrados, documentação e registro de IA atualizados.

## Visão por dia

### Dia 1

| ID | Issue | Prioridade | Área | Depende de |
| --- | --- | --- | --- | --- |
| [REQ-01](#req-01) | Criar o repositório e a base do projeto | P1 | projeto | — |
| [REQ-02](#req-02) | Docker Compose com PostgreSQL e Dockerfile do app | P1 | infra | REQ-01 |
| [REQ-03](#req-03) | Migration inicial e seed | P1 | banco | REQ-02 |
| [REQ-04](#req-04) | Configuração validada e composition root | P1 | projeto | REQ-01 |
| [REQ-05](#req-05) | Domínio: dinheiro, status e classes de usuário | P1 | domínio | REQ-01 |
| [REQ-06](#req-06) | Adapter do gateway Juntos Se Faz | P1 | gateways | REQ-04, REQ-05 |
| [REQ-07](#req-07) | Adapter do gateway Pagsmile | P1 | gateways | REQ-04, REQ-05 |
| [REQ-08](#req-08) | Registro de gateways e opções do checkout | P1 | gateways | REQ-06, REQ-07 |
| [REQ-09](#req-09) | Catálogo com busca, filtro e paginação | P1 | catálogo | REQ-03 |

### Dia 2

| ID | Issue | Prioridade | Área | Depende de |
| --- | --- | --- | --- | --- |
| [REQ-10](#req-10) | Cadastro, login e sessão | P1 | autenticação | REQ-03, REQ-04 |
| [REQ-11](#req-11) | Carrinho | P1 | carrinho | REQ-10 |
| [REQ-12](#req-12) | Checkout com escolha de gateway | P1 | checkout | REQ-08, REQ-11 |
| [REQ-13](#req-13) | Página do Pix e exibição do status | P1 | pagamentos | REQ-12 |
| [REQ-14](#req-14) | Aprovação segura e simulação de pagamento | P1 | pagamentos | REQ-12 |
| [REQ-15](#req-15) | Pix vencido e nova tentativa | P2 | pagamentos | REQ-13 |
| [REQ-16](#req-16) | Meus pedidos e Meus livros com download protegido | P1 | conta | REQ-14 |
| [REQ-17](#req-17) | Segurança transversal | P1 | segurança | REQ-04 |
| [REQ-18](#req-18) | Tratamento de erros e feedback ao usuário | P1 | erros | REQ-04 |

### Dia 3

| ID | Issue | Prioridade | Área | Depende de |
| --- | --- | --- | --- | --- |
| [REQ-19](#req-19) | Webhook da Pagsmile | P2 | webhook | REQ-14 |
| [REQ-20](#req-20) | Consulta periódica da Pagsmile | P2 | pagamentos | REQ-13, REQ-07 |
| [REQ-21](#req-21) | Programa de afiliados | P2 | afiliados | REQ-14 |
| [REQ-22](#req-22) | Funcionários, papéis e painel interno | P3 | admin | REQ-10, REQ-14 |
| [REQ-23](#req-23) | Documentação da API (OpenAPI/Swagger) | P2 | documentação | REQ-13 |
| [REQ-24](#req-24) | Integração contínua com GitHub Actions | P2 | infra | REQ-03 |
| [REQ-25](#req-25) | README completo | P1 | documentação | REQ-23 |
| [REQ-26](#req-26) | Rodada final de evals e revisão de segurança | P1 | qualidade | REQ-19, REQ-21 |
| [REQ-27](#req-27) | Teste manual nos dois sandboxes | P1 | qualidade | REQ-16, REQ-20 |
| [REQ-28](#req-28) | Deploy no Render (fora da entrega) | P3 | infra | REQ-24 |
| [REQ-29](#req-29) | Entregar o desafio | P1 | entrega | REQ-25, REQ-26, REQ-27 |

## Rastreabilidade: requisitos do desafio e da vaga

Cada requisito oficial aponta para as issues que o atendem.

| Fonte | Requisito | Issues |
| --- | --- | --- |
| Desafio — front-end | Interface funcional e responsiva | REQ-09, REQ-13 |
| Desafio — front-end | Formulário que inicia a transação | REQ-12 |
| Desafio — front-end | Exibição do status do pagamento | REQ-13 |
| Desafio — front-end | Tratamento de erros e feedback visual | REQ-13, REQ-18 |
| Desafio — back-end | API própria | REQ-12, REQ-13, REQ-23 |
| Desafio — back-end | Integração com o gateway | REQ-06, REQ-07, REQ-08 |
| Desafio — back-end | Criação e consulta de pagamentos | REQ-07, REQ-12, REQ-13 |
| Desafio — back-end | Persistência de dados | REQ-03 |
| Desafio — back-end | Validação de entradas | REQ-12, REQ-17 |
| Desafio — back-end | Tratamento de erros e exceções | REQ-18 |
| Desafio — back-end | Armazenamento seguro de credenciais | REQ-01, REQ-04 |
| Desafio — diferencial | Autenticação de usuários | REQ-10 |
| Desafio — diferencial | Histórico de transações | REQ-16 |
| Desafio — diferencial | Integração com ambos os gateways | REQ-07, REQ-08 |
| Desafio — diferencial | Webhooks | REQ-19 |
| Desafio — diferencial | Testes automatizados | todas (TDD), REQ-26 |
| Desafio — diferencial | Docker e Docker Compose | REQ-02 |
| Desafio — diferencial | Deploy | REQ-28 (fora da entrega; projeto pronto para deploy) |
| Desafio — diferencial | Boas práticas de segurança | REQ-17 |
| Desafio — diferencial | Documentação da API | REQ-23 |
| Desafio — entrega | Repositório novo, sem fork | REQ-01 |
| Desafio — entrega | Sem credenciais; .env.example | REQ-01, REQ-29 |
| Desafio — entrega | README com 14 itens e uso de IA | REQ-25 |
| Desafio — entrega | Envio dos links em até 3 dias úteis | REQ-29 |
| Vaga | Node.js, Express, EJS, HTML5, CSS3 | REQ-09 a REQ-16 |
| Vaga | PostgreSQL, SQL e modelagem | REQ-03 |
| Vaga | Docker e Docker Compose | REQ-02 |
| Vaga | APIs REST e HTTP | REQ-06, REQ-07, REQ-23 |
| Vaga | Autenticação, autorização e segurança web | REQ-10, REQ-17, REQ-22 |
| Vaga | Integrações de pagamento e webhooks | REQ-06, REQ-07, REQ-19 |
| Vaga | Testes automatizados e revisão de código | REQ-26 |
| Vaga | CI/CD e GitHub Actions | REQ-24 |
| Vaga | Noções de AWS (EC2, S3, RDS) | REQ-28 (explicação no README) |
| Vaga | Programa de afiliados e painel administrativo | REQ-21, REQ-22 |
| Vaga | TypeScript e Firebase (diferenciais) | Fora do escopo: JavaScript e PostgreSQL por prazo; citar no README como próximos passos |

## Issues de trabalho

### REQ-01

**Criar o repositório e a base do projeto** · P1 · Dia 1 · área: projeto  
Origem: Regras de entrega do desafio

Repositório novo e independente (sem fork) com a estrutura de pastas da arquitetura, scripts npm e ferramentas de qualidade.

Critérios de aceite:

- [ ] Repositório novo na conta do Lucas, sem fork, acessível aos avaliadores
- [ ] Estrutura de pastas igual a docs/arquitetura/arquitetura.md
- [ ] package.json com scripts dev, test, lint, db:migrate, db:seed, db:reset
- [ ] ESLint + Prettier configurados; make lint passa (dentro do Docker)
- [ ] .gitignore ignora .env, node_modules, coverage e storage/private
- [ ] .env.example com todas as variáveis, sem valores sensíveis
- [ ] CLAUDE.md, .claude/, evals/ e docs/ versionados
- [ ] Makefile com up, test, lint, install, migrate, seed, reset e shell; nenhum comando exige Node no computador

Evals: `PAG-18`, `ARQ-26`  
Depende de: —  
Decisões: ADR-003, ADR-022

### REQ-02

**Docker Compose com PostgreSQL e Dockerfile do app** · P1 · Dia 1 · área: infra  
Origem: Requisito da vaga (Docker e Docker Compose); diferencial do desafio

Dois composes: docker-compose.yml (avaliador, imagem prod) e docker-compose.dev.yml (desenvolvimento, imagem dev com código montado). Banco e e-books em volumes do Docker.

Critérios de aceite:

- [ ] docker-compose.yml com Postgres 16, healthcheck e depends_on service_healthy
- [ ] docker-compose.dev.yml: imagem dev, código montado, node_modules em volume (binários Linux), TEST_DATABASE_URL para estante_test, Postgres só em 127.0.0.1:5433
- [ ] Volumes nomeados do Docker: pgdata (dados do Postgres) e ebooks (PDFs em /app/storage/private); nenhuma pasta do host montada no container
- [ ] Dockerfile com alvos dev (todas as dependências) e prod (npm ci --omit=dev, USER node, HEALTHCHECK)
- [ ] Dockerfile cria /app/storage/private com dono node, para o seed conseguir gravar no volume
- [ ] Pacotes usados por db:migrate e db:seed ficam em dependencies (a imagem não instala devDependencies)
- [ ] .dockerignore sem .env, node_modules, tests e storage/private
- [ ] docker compose down -v && docker compose up recria banco e e-books do zero na primeira tentativa

Evals: `ARQ-16`, `ARQ-17`  
Depende de: REQ-01  
Decisões: ADR-017, ADR-019, ADR-022

### REQ-03

**Migration inicial e seed** · P1 · Dia 1 · área: banco  
Origem: Requisito mínimo do desafio: persistência de dados

Aplicar db/migrations/001_initial.sql (15 tabelas) e criar o seed com produtos, papéis, permissões e usuários de teste.

Critérios de aceite:

- [ ] Migration aplicada por make migrate (scripts/migrate.js: cada arquivo numa transação, controle em schema_migrations)
- [ ] Seed com 12 e-books fictícios (R$ 3,50 a R$ 14,00), 1 inativo, papéis e permissões da matriz
- [ ] PDFs fictícios dos e-books versionados em db/seeds/ebooks/; o seed copia para STORAGE_DIR (idempotente) e todo products.file_key aponta para um arquivo existente
- [ ] Usuários de teste: cliente, afiliado, admin e suporte, com senha em hash gerado no seed
- [ ] Testes do banco da modelagem passam (CHECK, UNIQUE, índice parcial, autoindicação, paid_at)
- [ ] Helper withTransaction com ROLLBACK no erro e release() no finally

Evals: `PAG-03`, `PAG-04`, `PAG-05`, `PAG-11`, `ARQ-04`, `ARQ-11`, `ARQ-12`  
Depende de: REQ-02  
Decisões: ADR-006, ADR-007, ADR-011, ADR-012, ADR-019

### REQ-04

**Configuração validada e composition root** · P1 · Dia 1 · área: projeto  
Origem: Requisito mínimo: armazenamento seguro de credenciais

src/config/env.js valida o .env com zod; src/container.js monta pool, repositories, gateways e services.

Critérios de aceite:

- [ ] App não sobe sem DATABASE_URL ou com SESSION_SECRET menor que 32 caracteres, com mensagem clara
- [ ] Gateway sem credencial fica desabilitado em vez de derrubar o app
- [ ] Um único Pool, criado no container
- [ ] Logger pino com requestId e campos sensíveis mascarados
- [ ] Services recebem dependências pelo construtor; nenhum service importa express, pg ou axios
- [ ] PAYMENT_SIMULATION_ENABLED aceita só 'true' ou 'false' (padrão 'false'); não usar z.coerce.boolean, que transforma o texto 'false' em true

Evals: `ARQ-01`, `ARQ-02`, `ARQ-08`, `ARQ-09`, `PAG-18`, `PAG-25`  
Depende de: REQ-01  
Decisões: ADR-003, ADR-021

### REQ-05

**Domínio: dinheiro, status e classes de usuário** · P1 · Dia 1 · área: domínio  
Origem: Regras de negócio do projeto

Funções puras e classes do domínio, sem banco nem rede.

Critérios de aceite:

- [ ] money.js: centavos para reais em número (JSF) e em texto (Pagsmile); texto ou número para centavos
- [ ] paymentStatus.js: tabela de transições; transição inválida lança ConflictError (409)
- [ ] Classes User, Customer, Affiliate (commissionFor, referralLink) e Employee (can, hasRole)
- [ ] Comissão de 999 centavos a 1000 bps = 99 centavos
- [ ] Cobertura de 100% em src/domain

Evals: `PAG-01`, `PAG-05`, `PAG-23`, `PAG-32`, `PAG-40`  
Depende de: REQ-01  
Decisões: ADR-006, ADR-011

### REQ-06

**Adapter do gateway Juntos Se Faz** · P1 · Dia 1 · área: gateways  
Origem: Requisito mínimo: integração com o gateway (25% da nota)

JuntosSeFazGateway: criar Pix, simular aprovação ou recusa, health, tradução de erros e status.

Critérios de aceite:

- [ ] POST /payments com Bearer token, amount em reais (número), reference = merchant_reference
- [ ] simulate(id, approve|decline) chama /payments/:id/approve ou /decline
- [ ] 401, 422, 429, 503 e timeout viram GatewayError com mensagem amigável
- [ ] Mapeamento approved|confirmed|captured -> approved; desconhecido -> pending + log
- [ ] Testes com nock e fixtures das respostas reais; nenhum teste chama a rede

Evals: `PAG-14`, `PAG-15`, `PAG-16`, `PAG-17`, `PAG-23`, `ARQ-14`  
Depende de: REQ-04, REQ-05  
Decisões: ADR-002, ADR-004, ADR-005

### REQ-07

**Adapter do gateway Pagsmile** · P1 · Dia 1 · área: gateways  
Origem: Diferencial do desafio: integração com ambos os gateways

PagsmileGateway: criar Pix, consultar, mapear status, calcular expiração.

Critérios de aceite:

- [ ] POST /trade/pay com Basic auth, out_trade_no estante-<uuid>, order_amount em texto, timestamp yyyy-MM-dd HH:mm:ss
- [ ] POST /trade/query; order_amount aceito como texto ou número
- [ ] expires_at = agora + expired segundos (relógio injetado)
- [ ] PROCESSING->pending, SUCCESS->approved, CANCEL->cancelled, REFUNDED->refunded
- [ ] Erro 40002 duplicate-out_trade_no tratado
- [ ] Fixtures copiadas do teste real de 29/11/2026

Evals: `PAG-04`, `PAG-14`, `PAG-22`, `PAG-31`, `PAG-32`, `PAG-33`, `PAG-36`, `ARQ-14`  
Depende de: REQ-04, REQ-05  
Decisões: ADR-002, ADR-005, ADR-016

### REQ-08

**Registro de gateways e opções do checkout** · P1 · Dia 1 · área: gateways  
Origem: Decisão do Lucas: escolha do gateway no checkout

registry.get(nome) e registry.available() para montar as opções do checkout.

Critérios de aceite:

- [ ] Gateway inexistente: 400; gateway sem credencial: 503 'indisponível no momento'
- [ ] available() lista os dois com enabled true/false
- [ ] Sem credenciais da Pagsmile, o fluxo com Juntos Se Faz continua funcionando

Evals: `PAG-25`  
Depende de: REQ-06, REQ-07  
Decisões: ADR-002, ADR-005

### REQ-09

**Catálogo com busca, filtro e paginação** · P1 · Dia 1 · área: catálogo  
Origem: Requisito mínimo: interface funcional e responsiva

Páginas / e /produto/:id em EJS, no estilo do catálogo da empresa.

Critérios de aceite:

- [ ] Busca por título (q), filtro por formato e paginação (?pagina=)
- [ ] Só produtos ativos; cards com capa, título, autor, preço e botão Adicionar
- [ ] Layout responsivo; nenhum script inline
- [ ] Consultas parametrizadas

Evals: `PAG-26`, `PAG-27`, `ARQ-07`  
Depende de: REQ-03  
Decisões: ADR-003

### REQ-10

**Cadastro, login e sessão** · P1 · Dia 2 · área: autenticação  
Origem: Diferencial do desafio (autenticação); vaga cita autenticação e autorização

Cadastro cria users + customers; login com sessão no servidor.

Critérios de aceite:

- [ ] Cadastro cria users e customers na mesma transação; e-mail único sem diferenciar maiúsculas
- [ ] Senha com bcrypt (custo 10 a 12); mensagem única 'e-mail ou senha inválidos'
- [ ] express-session + connect-pg-simple; cookie httpOnly, sameSite=lax, secure em produção
- [ ] regenerate() no login; destroy() no logout; rate limit no login
- [ ] Carrinho de visitante copiado para cart_items no login

Evals: `PAG-43`, `PAG-44`, `ARQ-25`  
Depende de: REQ-03, REQ-04  
Decisões: ADR-008, ADR-011

### REQ-11

**Carrinho** · P1 · Dia 2 · área: carrinho  
Origem: Decisão do Lucas: carrinho com vários itens

Adicionar, remover e ver o carrinho; formulário funciona sem JavaScript e com fetch (JSON).

Critérios de aceite:

- [ ] Mesmo e-book não entra duas vezes; e-book já comprado não entra
- [ ] Carrinho não guarda preço; total com preços atuais
- [ ] Rota responde HTML ou JSON conforme Accept
- [ ] Contador do carrinho no cabeçalho

Evals: `PAG-41`, `PAG-42`, `ARQ-22`  
Depende de: REQ-10  
Decisões: ADR-009

### REQ-12

**Checkout com escolha de gateway** · P1 · Dia 2 · área: checkout  
Origem: Requisito mínimo: formulário que inicia a transação; criar pagamentos

Carrinho vira pedido + itens + pagamento pending; depois chama o gateway escolhido.

Critérios de aceite:

- [ ] Formulário com nome, e-mail, CPF (validado) e escolha do gateway; validação zod no servidor
- [ ] Preço lido do banco; pedido, itens e pagamento gravados e COMMIT antes da chamada HTTP
- [ ] Clique duplo não cria dois pagamentos (índice parcial + tratamento do 23505)
- [ ] Afiliado do cookie aplicado se ativo e diferente do comprador
- [ ] CPF enviado à Pagsmile e não gravado no banco
- [ ] Falha do gateway: pagamento pending sem Pix e mensagem para tentar de novo
- [ ] Resposta do gateway sanitizada (sem CPF, e-mail, dados bancários) antes de gravar em gateway_response
- [ ] Controller só valida e chama CheckoutService; regra toda no service

Evals: `PAG-02`, `PAG-03`, `PAG-21`, `PAG-30`, `PAG-37`, `ARQ-01`, `ARQ-03`, `ARQ-04`, `ARQ-21`  
Depende de: REQ-08, REQ-11  
Decisões: ADR-004, ADR-018

### REQ-13

**Página do Pix e exibição do status** · P1 · Dia 2 · área: pagamentos  
Origem: Requisito mínimo: exibição do status do pagamento; feedback visual

QR Code, botão copiar com plano B, status atualizado por polling.

Critérios de aceite:

- [ ] QR gerado a partir do pix_code (JSF) ou qr_code_url (Pagsmile)
- [ ] Botão 'Copiar código Pix' com plano B (selecionar o texto)
- [ ] GET /api/payments/:id a cada 3 s lê o banco; para quando sai de pending ou vence
- [ ] Só o dono vê o pagamento (404 para outros); Cache-Control: no-store
- [ ] Estados visuais: aguardando, aprovado, recusado, expirado

Evals: `PAG-13`, `PAG-19`, `PAG-34`, `ARQ-15`, `ARQ-20`  
Depende de: REQ-12  
Decisões: ADR-015

### REQ-14

**Aprovação segura e simulação de pagamento** · P1 · Dia 2 · área: pagamentos  
Origem: Requisito mínimo: integração com o gateway; regra de negócio central

PaymentService.approve/decline e botão 'Simular pagamento' (só Juntos Se Faz), ligado pela variável PAYMENT_SIMULATION_ENABLED, e não pelo NODE_ENV.

Critérios de aceite:

- [ ] Aprova só se pending e valor e moeda conferem; senão não muda nada
- [ ] Uma transação: payments approved + payment_events + orders paid + comissão
- [ ] event_key único: repetir a aprovação não duplica
- [ ] Rota de simulação só é registrada com PAYMENT_SIMULATION_ENABLED=true (padrão: false); desligada, devolve 404 e o botão não aparece
- [ ] A simulação decide pela variável, nunca pelo NODE_ENV: um deploy (planejado no Render) rodaria NODE_ENV=production com a simulação ligada
- [ ] Simulação só para pagamentos do gateway Juntos Se Faz e só de pedidos do próprio usuário, com CSRF
- [ ] Com a simulação ligada, a página do Pix mostra o aviso "Ambiente de testes: nenhum dinheiro real"
- [ ] Duas aprovações concorrentes geram um único pedido pago

Evals: `PAG-05`, `PAG-06`, `PAG-11`, `PAG-29`, `PAG-35`, `PAG-38`  
Depende de: REQ-12  
Decisões: ADR-004, ADR-021

### REQ-15

**Pix vencido e nova tentativa** · P2 · Dia 2 · área: pagamentos  
Origem: Regra do projeto (expiração observada no sandbox: 7200 s)

Pagamento vencido vira expired e o cliente gera novo Pix para o mesmo pedido.

Critérios de aceite:

- [ ] expires_at calculado pela aplicação; pending vencido vira expired
- [ ] Botão 'Gerar novo Pix' cria novo pagamento (qualquer gateway) para o mesmo pedido
- [ ] Pedido continua pending

Evals: `PAG-24`, `PAG-31`, `PAG-33`  
Depende de: REQ-13  

### REQ-16

**Meus pedidos e Meus livros com download protegido** · P1 · Dia 2 · área: conta  
Origem: Diferencial do desafio: histórico de transações

Histórico de pedidos com status e download dos e-books pagos.

Critérios de aceite:

- [ ] Meus pedidos: títulos, valor, status do pedido e do último pagamento, sem N+1
- [ ] Meus livros: só pedidos pagos
- [ ] Download pela rota protegida; caminho vem de products.file_key dentro de STORAGE_DIR
- [ ] Pedido não pago: 403; tentativa com ../: 404

Evals: `PAG-19`, `PAG-20`, `ARQ-10`, `ARQ-23`  
Depende de: REQ-14  

### REQ-17

**Segurança transversal** · P1 · Dia 2 · área: segurança  
Origem: Critério de avaliação: segurança e validação (10%); vaga: segurança web

Middlewares de segurança na ordem documentada.

Critérios de aceite:

- [ ] helmet com CSP script-src 'self' e script-src-attr 'none'
- [ ] CSRF em todos os formulários, exceto o webhook
- [ ] Rate limit geral, no login e no checkout
- [ ] Limite de 32 KB nos parsers
- [ ] npm audit sem vulnerabilidades altas

Evals: `PAG-27`, `PAG-28`, `ARQ-05`, `ARQ-07`, `ARQ-26`  
Depende de: REQ-04  
Decisões: ADR-003

### REQ-18

**Tratamento de erros e feedback ao usuário** · P1 · Dia 2 · área: erros  
Origem: Requisito mínimo: tratamento de erros e exceções; feedback visual

Classes de erro, errorHandler único e páginas/JSON de erro.

Critérios de aceite:

- [ ] ValidationError 422 com mensagens por campo; Forbidden 403; NotFound 404; Conflict 409; GatewayError 502/503
- [ ] JSON padrão { error: { code, message, fields, requestId } } para Accept JSON
- [ ] Página amigável para HTML; sem stack trace em produção
- [ ] Erros async chegam ao errorHandler

Evals: `ARQ-06`, `ARQ-22`, `ARQ-24`  
Depende de: REQ-04  

### REQ-19

**Webhook da Pagsmile** · P2 · Dia 3 · área: webhook  
Origem: Diferencial do desafio: webhooks

POST /api/webhooks/pagsmile com assinatura, janela de tempo e idempotência.

Critérios de aceite:

- [ ] Montado com express.raw antes do parser JSON
- [ ] HMAC-SHA256 do corpo bruto com timingSafeEqual; t fora da janela recusado; inválido 401
- [ ] Resposta 200 'success' rápida
- [ ] Mesmo evento repetido não muda nada
- [ ] Testado com chave própria (a credencial pública não tem SecretKey)

Evals: `PAG-07`, `PAG-08`, `PAG-09`, `PAG-10`, `PAG-11`, `PAG-12`, `ARQ-05`  
Depende de: REQ-14  
Decisões: ADR-015, ADR-016

### REQ-20

**Consulta periódica da Pagsmile** · P2 · Dia 3 · área: pagamentos  
Origem: Decisão de arquitetura: polling + webhook

Para pagamento Pagsmile pendente, consultar /trade/query no máximo a cada 15 s.

Critérios de aceite:

- [ ] 10 consultas de status em 15 s geram no máximo 1 chamada ao gateway
- [ ] Para quando o status sai de pending ou o Pix vence

Evals: `ARQ-20`, `PAG-34`  
Depende de: REQ-13, REQ-07  
Decisões: ADR-015

### REQ-21

**Programa de afiliados** · P2 · Dia 3 · área: afiliados  
Origem: Decisão do Lucas: afiliados (a empresa tem programa de afiliados)

Link ?ref=, ativação do perfil, comissão e painel.

Critérios de aceite:

- [ ] ?ref=codigo grava cookie httpOnly de 30 dias
- [ ] Qualquer usuário ativa o perfil de afiliado com a mesma conta
- [ ] Comissão criada só com pedido pago, uma por pedido, arredondada para baixo
- [ ] Disponível após 7 dias; reembolso cancela
- [ ] Painel com vendas e totais por status

Evals: `PAG-37`, `PAG-38`, `PAG-39`, `PAG-40`  
Depende de: REQ-14  
Decisões: ADR-010

### REQ-22

**Funcionários, papéis e painel interno** · P3 · Dia 3 · área: admin  
Origem: Decisão do Lucas: funcionários com papéis; vaga: painel administrativo e autorização

requirePermission e tela /admin/pedidos com reembolso protegido.

Critérios de aceite:

- [ ] requirePermission lê permissões do banco a cada requisição
- [ ] Cliente comum: 403 em /admin
- [ ] Suporte não reembolsa (403); financeiro reembolsa
- [ ] Funcionário inactive ou usuário blocked perdem acesso na hora
- [ ] Reembolso cancela a comissão

Evals: `PAG-45`, `PAG-46`, `PAG-39`  
Depende de: REQ-10, REQ-14  
Decisões: ADR-011, ADR-012

### REQ-23

**Documentação da API (OpenAPI/Swagger)** · P2 · Dia 3 · área: documentação  
Origem: Diferencial do desafio: documentação da API

openapi/openapi.yaml servido em /api-docs (fora de docs/, que não entra na imagem Docker).

Critérios de aceite:

- [ ] Todas as rotas /api com corpo, respostas e erros
- [ ] Exemplos com valores do sandbox
- [ ] Swagger acessível em /api-docs

Evals: `ARQ-28`  
Depende de: REQ-13  

### REQ-24

**Integração contínua com GitHub Actions** · P2 · Dia 3 · área: infra  
Origem: Diferencial da vaga: CI/CD e GitHub Actions

Lint, migrations e testes contra Postgres real a cada push.

Critérios de aceite:

- [ ] Workflow com serviço Postgres 16
- [ ] npm ci, lint, db:migrate, test --coverage, npm audit --audit-level=high
- [ ] Sem segredos reais; gateways mockados
- [ ] Badge de CI no README

Evals: `ARQ-11`, `ARQ-13`, `ARQ-19`, `ARQ-26`  
Depende de: REQ-03  
Decisões: ADR-017

### REQ-25

**README completo** · P1 · Dia 3 · área: documentação  
Origem: Requisito do desafio: README com 14 itens (10% da nota)

README com todos os itens pedidos e a seção de uso de IA.

Critérios de aceite:

- [ ] Nome, descrição, objetivo, tecnologias, como rodar, variáveis de ambiente
- [ ] Gateways integrados, como funciona a integração, funcionalidades, decisões técnicas
- [ ] Como rodar os testes, documentação da API, link hospedado (se houver)
- [ ] Seção de uso de IA preenchida a partir de docs/ia/ e do resumo dos evals
- [ ] Prints ou GIF do fluxo; usuários de teste do seed
- [ ] Seguir o README numa pasta limpa funciona

Evals: `ARQ-28`  
Depende de: REQ-23  
Decisões: ADR-013, ADR-014

### REQ-26

**Rodada final de evals e revisão de segurança** · P1 · Dia 3 · área: qualidade  
Origem: Decisões do Lucas: TDD e evals

Rodar todos os evals críticos e altos e uma revisão independente antes da entrega.

Critérios de aceite:

- [ ] node evals/run.js resumo sem críticos falhando
- [ ] Revisão com o subagente revisor-seguranca sem achados críticos abertos
- [ ] Cobertura de 80% ou mais em domain e services
- [ ] Histórico do Git com test: antes de feat:

Evals: `ARQ-27`  
Depende de: REQ-19, REQ-21  
Decisões: ADR-013, ADR-014

### REQ-27

**Teste manual nos dois sandboxes** · P1 · Dia 3 · área: qualidade  
Origem: Requisito mínimo: integração funcionando de verdade

Fluxo completo com os gateways reais de teste.

Critérios de aceite:

- [ ] Checkout com Juntos Se Faz: criar Pix, simular aprovação, baixar e-book
- [ ] Checkout com Pagsmile: criar Pix, ver QR, consultar status (fica PROCESSING no sandbox)
- [ ] Erros: token inválido, gateway sem credencial, CPF inválido
- [ ] Prints/GIF para o README

Depende de: REQ-16, REQ-20  
Decisões: ADR-016

### REQ-28

**Deploy no Render** · P3 · Dia 3 · área: infra  
Origem: Diferencial do desafio: deploy; vaga cita AWS

> **Fora da entrega (01/12/2026):** o Lucas decidiu não publicar o projeto. Os itens de código desta issue (`trust proxy`, health check, migrations e seed no início do container, simulação por variável) já estão prontos; os itens do painel do Render não foram feitos. O README explica o caminho no Render e na AWS.

Publicar o app no Render (Web Service pelo Dockerfile + Render Postgres) e explicar no README como seria na AWS.

Critérios de aceite:

- [ ] Web Service no Render construído pelo mesmo Dockerfile, com deploy automático a cada push na main
- [ ] Render Postgres ligado ao app pela DATABASE_URL interna
- [ ] Migrations e seed rodam no início do container; os PDFs de exemplo vêm da imagem (o disco do Render é temporário)
- [ ] app.set('trust proxy', 1) em produção, para o cookie secure da sessão e o rate limit por IP real funcionarem atrás do proxy do Render
- [ ] GET /api/health configurado como health check do Render
- [ ] Variáveis de ambiente configuradas no painel do Render, sem segredos no repositório
- [ ] PAYMENT_SIMULATION_ENABLED=true no Render, para o avaliador conseguir pagar com o Juntos Se Faz (staging sem webhook)
- [ ] Webhook da Pagsmile apontando para a URL pública (opcional)
- [ ] README com o link público, aviso de que o plano gratuito hiberna (primeiro acesso lento) e explicação do caminho AWS (EC2, RDS, S3)

Evals: `ARQ-16`, `ARQ-18`  
Depende de: REQ-24  
Decisões: ADR-017, ADR-020, ADR-021

### REQ-29

**Entregar o desafio** · P1 · Dia 3 · área: entrega  
Origem: Instruções do e-mail da segunda etapa

Responder o e-mail com os links dentro do prazo.

Critérios de aceite:

- [ ] Repositório público ou com acesso dado aos avaliadores
- [ ] Nenhum segredo no histórico do Git
- [ ] Resposta ao e-mail com o link do repositório (sem deploy; o Swagger roda em `/api-docs` no ambiente local)
- [ ] Dentro de 3 dias úteis do e-mail

Evals: `PAG-18`  
Depende de: REQ-25, REQ-26, REQ-27  

## Decisões já tomadas

Criadas no GitHub como issues fechadas, para o histórico mostrar quando e por que cada decisão foi tomada.

| ID | Decisão | Origem | Registro |
| --- | --- | --- | --- |
| DEC-001 | Mini-livraria digital com pagamento Pix | Sugestão da IA, aceita pelo Lucas | [ADR-001](../arquitetura/decisoes/ADR-001-mini-livraria-digital-com-pagamento-pix.md) |
| DEC-002 | Integrar os dois gateways, com escolha no checkout | Decisão do Lucas | [ADR-002](../arquitetura/decisoes/ADR-002-integrar-os-dois-gateways-com-escolha-no-checkout.md) |
| DEC-003 | Monólito Express em camadas com páginas EJS | Sugestão da IA, aprovada pelo Lucas | [ADR-003](../arquitetura/decisoes/ADR-003-monolito-express-em-camadas-com-paginas-ejs.md) |
| DEC-004 | Banco de dados como fonte da verdade do status | Sugestão da IA | [ADR-004](../arquitetura/decisoes/ADR-004-banco-de-dados-como-fonte-da-verdade-do-status.md) |
| DEC-005 | Padrão Strategy para gateways, com registro | Sugestão da IA | [ADR-005](../arquitetura/decisoes/ADR-005-padrao-strategy-para-gateways-com-registro.md) |
| DEC-006 | Dinheiro em centavos inteiros | Sugestão da IA | [ADR-006](../arquitetura/decisoes/ADR-006-dinheiro-em-centavos-inteiros.md) |
| DEC-007 | SQL com pg e migrations, sem ORM | Sugestão da IA | [ADR-007](../arquitetura/decisoes/ADR-007-sql-com-pg-e-migrations-sem-orm.md) |
| DEC-008 | Sessão no servidor com cookie httpOnly | Sugestão da IA | [ADR-008](../arquitetura/decisoes/ADR-008-sessao-no-servidor-com-cookie-httponly.md) |
| DEC-009 | Carrinho com vários itens | Decisão do Lucas | [ADR-009](../arquitetura/decisoes/ADR-009-carrinho-com-varios-itens.md) |
| DEC-010 | Programa de afiliados com comissão liberada em 7 dias | Decisão do Lucas (escopo); regras sugeridas pela IA | [ADR-010](../arquitetura/decisoes/ADR-010-programa-de-afiliados-com-comissao-liberada-em-7-dias.md) |
| DEC-011 | Usuário base com perfis de cliente, afiliado e funcionário | Decisão do Lucas | [ADR-011](../arquitetura/decisoes/ADR-011-usuario-base-com-perfis-de-cliente-afiliado-e-funcionario.md) |
| DEC-012 | Papéis e permissões (RBAC) só para funcionários | Decisão do Lucas (papéis em funcionários); RBAC sugerido pela IA | [ADR-012](../arquitetura/decisoes/ADR-012-papeis-e-permissoes-rbac-so-para-funcionarios.md) |
| DEC-013 | Desenvolvimento guiado por testes (TDD) | Decisão do Lucas | [ADR-013](../arquitetura/decisoes/ADR-013-desenvolvimento-guiado-por-testes-tdd.md) |
| DEC-014 | Evals para avaliar código sugerido por IA | Decisão do Lucas | [ADR-014](../arquitetura/decisoes/ADR-014-evals-para-avaliar-codigo-sugerido-por-ia.md) |
| DEC-015 | Polling com consulta ao gateway, além do webhook | Sugestão da IA | [ADR-015](../arquitetura/decisoes/ADR-015-polling-com-consulta-ao-gateway-alem-do-webhook.md) |
| DEC-016 | Credencial pública de sandbox da Pagsmile | Sugestão da IA, validada em teste real | [ADR-016](../arquitetura/decisoes/ADR-016-credencial-publica-de-sandbox-da-pagsmile.md) |
| DEC-017 | Docker Compose e CI com GitHub Actions | Sugestão da IA | [ADR-017](../arquitetura/decisoes/ADR-017-docker-compose-e-ci-com-github-actions.md) |
| DEC-018 | Não guardar CPF nem dados bancários | Sugestão da IA | [ADR-018](../arquitetura/decisoes/ADR-018-nao-guardar-cpf-nem-dados-bancarios.md) |
| DEC-019 | Storage dos e-books em volume do Docker | Decisão do Lucas | [ADR-019](../arquitetura/decisoes/ADR-019-storage-dos-e-books-em-volume-do-docker.md) |
| DEC-020 | Deploy no Render | Decisão do Lucas | [ADR-020](../arquitetura/decisoes/ADR-020-deploy-no-render.md) |
| DEC-021 | Simulação de pagamento por variável de ambiente | Sugestão da IA, aprovada pelo Lucas | [ADR-021](../arquitetura/decisoes/ADR-021-simulacao-de-pagamento-por-variavel-de-ambiente.md) |
| DEC-022 | Desenvolvimento inteiro dentro do Docker | Decisão do Lucas | [ADR-022](../arquitetura/decisoes/ADR-022-desenvolvimento-inteiro-dentro-do-docker.md) |
