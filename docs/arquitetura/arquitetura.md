# Arquitetura do sistema — Estante Pix

Atualizado em 30/11/2026 · Autor: Lucas · Status: aprovada

## Visão geral

O Estante Pix é **um único app Node.js + Express, organizado em camadas, que renderiza páginas EJS no servidor e conversa com PostgreSQL e com dois gateways de pagamento**. É a mesma forma que o site da Juntos Se Faz aparenta ter: um monólito Express com páginas geradas no servidor, `helmet`, `express-rate-limit` e loja e gateway no mesmo app. Um monólito bem dividido é a escolha certa para um júnior em 3 dias: um só deploy, um só banco e nenhuma comunicação entre serviços para depurar.

```mermaid
flowchart LR
    nav["Navegador<br/>cliente, afiliado<br/>ou funcionário"]
    subgraph app["App Node.js + Express (container Docker)"]
        direction TB
        rotas["Rotas<br/>páginas EJS, API JSON e webhook"]
        mw["Middlewares<br/>helmet, sessão, CSRF, rate limit, permissão"]
        ctrl["Controllers<br/>validam a entrada e chamam um service"]
        svc["Services<br/>carrinho, checkout, pagamento, comissão"]
        gw["Gateways<br/>adapters (Strategy)"]
        repo["Repositories<br/>SQL com pg"]
        rotas --> mw --> ctrl --> svc
        svc --> gw
        svc --> repo
    end
    storage[("Storage privado<br/>PDFs dos e-books")]
    pg[("PostgreSQL 16<br/>dados + sessões")]
    jsf["Juntos Se Faz<br/>gateway staging"]
    ps["Pagsmile<br/>sandbox real"]
    nav -- "HTTPS + cookie" --> rotas
    svc --> storage
    repo --> pg
    gw --> jsf
    gw --> ps
    ps -. "webhook" .-> rotas
```

O navegador fala só com as rotas. Cada camada chama apenas a de baixo, e as regras de negócio ficam todas nos services. Banco, arquivos e gateways ficam escondidos atrás de repositories, storage e adapters. A linha tracejada é a notificação (webhook) que a Pagsmile envia de volta.

Princípios:

- **Server-side rendering com melhoria progressiva:** formulários funcionam sem JavaScript; com JavaScript, as mesmas rotas respondem JSON (como o carrinho do site da empresa).
- **Banco como fonte da verdade:** o status de pagamento vem do PostgreSQL, nunca do gateway em tempo real nem do navegador.
- **Dependências apontam para dentro:** services não conhecem Express, axios nem SQL; recebem repositories e gateways pelo construtor.
- **Seguro por padrão:** CSP rígida, cookie httpOnly, validação em toda entrada e permissão checada em toda rota interna.
- **Tudo sobe com `docker compose up`:** app e banco em containers.

Modelo de dados completo: [modelagem-banco.md](modelagem-banco.md).

## Camadas e regra de dependência

Cada camada tem uma responsabilidade e só chama a camada de baixo. A regra que mais importa: **services não sabem que existe Express, SQL ou HTTP**. Isso permite testar toda regra de negócio com objetos falsos, sem banco nem rede (TDD).

| Camada | Responsabilidade | Pode usar | Não pode |
| --- | --- | --- | --- |
| Rotas (`routes/`) | Ligar URL + método a middlewares e controller | middlewares, controllers | Ter regra de negócio |
| Middlewares (`middlewares/`) | Segurança e pré-condições: sessão, login, permissão, CSRF, rate limit | repositories só para ler permissões | Alterar dados |
| Controllers (`controllers/`) | Ler `req`, validar com zod, chamar um service, escolher HTML ou JSON | validators, services | Fazer SQL ou chamar gateway |
| Services (`services/`) | Regras: carrinho, checkout, transições de status, comissão, reembolso | domain, repositories, gateways, storage (pelo construtor) | Conhecer `req`, `res` ou SQL |
| Domain (`domain/`) | Classes `User`, `Customer`, `Affiliate`, `Employee` e regras puras (status, dinheiro) | nada externo | Acessar banco ou rede |
| Repositories (`repositories/`) | SQL parametrizado e transações; devolvem objetos de domínio | `pg` | Ter regra de negócio |
| Gateways (`gateways/`) | Falar com Juntos Se Faz e Pagsmile; traduzir valores e status | `axios`, config | Ler ou gravar no banco |

**Injeção de dependência sem framework.** Um único arquivo monta tudo (composition root); o resto do código recebe o que precisa pelo construtor.

```js
// src/container.js
const pool = new Pool({ connectionString: env.DATABASE_URL });

const repos = {
  users: new UsersRepository(pool),
  products: new ProductsRepository(pool),
  cart: new CartRepository(pool),
  orders: new OrdersRepository(pool),
  payments: new PaymentsRepository(pool),
  affiliates: new AffiliatesRepository(pool),
  employees: new EmployeesRepository(pool),
};

const gateways = createGatewayRegistry(env);         // { juntossefaz, pagsmile }
const storage = new PrivateStorage(env.STORAGE_DIR);

const services = {
  auth: new AuthService({ users: repos.users, cart: repos.cart }),
  cart: new CartService({ cart: repos.cart, products: repos.products, orders: repos.orders }),
  checkout: new CheckoutService({ pool, cart: repos.cart, orders: repos.orders, payments: repos.payments, affiliates: repos.affiliates, gateways }),
  payments: new PaymentService({ pool, payments: repos.payments, orders: repos.orders, gateways }),
  affiliates: new AffiliateService({ affiliates: repos.affiliates }),
  downloads: new DownloadService({ orders: repos.orders, storage }),
};

module.exports = { pool, repos, gateways, services };
```

Nos testes, o mesmo service recebe versões falsas: `new PaymentService({ payments: fakeRepo, gateways: { pagsmile: fakeGateway } })`.

## Estrutura de pastas

```
estante-pix/
├─ CLAUDE.md                     # contexto do projeto para o Claude Code
├─ .claude/                      # configurações, comandos e subagentes do Claude Code
├─ src/
│  ├─ server.js                  # sobe o HTTP e encerra com segurança (SIGTERM)
│  ├─ app.js                     # monta Express: middlewares, rotas, erros
│  ├─ container.js               # composition root (injeção de dependência)
│  ├─ config/env.js              # lê e valida o .env com zod; falha cedo
│  ├─ routes/                    # web, api, admin, webhook
│  ├─ middlewares/               # security, session, csrf, rateLimit, requireLogin, requirePermission, affiliateRef, validate, notFound, errorHandler
│  ├─ validators/                # schemas zod
│  ├─ controllers/               # auth, catalog, cart, checkout, payments, account, affiliate, admin, webhook
│  ├─ services/                  # AuthService, CartService, CheckoutService, PaymentService, AffiliateService, DownloadService
│  ├─ domain/                    # User, Customer, Affiliate, Employee, paymentStatus, money
│  ├─ repositories/              # users, products, cart, orders, payments, affiliates, employees
│  ├─ gateways/                  # PaymentGateway (contrato), JuntosSeFazGateway, PagsmileGateway, httpClient, registry
│  ├─ storage/PrivateStorage.js  # entrega PDFs de storage/private
│  ├─ errors/                    # AppError, GatewayError, NotFoundError, ForbiddenError...
│  ├─ lib/                       # logger (pino), qrcode, sanitize
│  └─ views/                     # layouts, partials, pages (EJS)
├─ public/                       # css, js (melhoria progressiva), imagens; nada sensível
├─ storage/private/              # PDFs (fora de public/)
├─ db/migrations/001_initial.sql
├─ db/seeds/
├─ tests/                        # unit, integration, helpers
├─ evals/                        # payment_evals.json, architecture_evals.json
├─ docs/
│  ├─ arquitetura/               # este documento, modelagem, decisões (ADRs)
│  ├─ ia/                        # registro do uso de IA
│  ├─ issues/                    # requisitos e decisões como issues
│  └─ openapi.yaml
├─ .github/workflows/ci.yml
├─ Dockerfile
├─ docker-compose.yml
├─ .env.example
└─ README.md
```

JavaScript do navegador fica só em `public/js` (nunca inline no EJS), porque a CSP só permite scripts do próprio domínio, como no site da empresa.

## Módulos

O sistema tem 9 módulos. A prioridade diz a ordem de entrega no prazo de 3 dias: P1 é o fluxo que precisa funcionar de ponta a ponta, P2 completa os requisitos e diferenciais, P3 entra se sobrar tempo.

| Módulo | Rotas principais | Service | Tabelas | Prioridade |
| --- | --- | --- | --- | --- |
| Autenticação | `GET/POST /entrar`, `GET/POST /cadastro`, `POST /sair` | AuthService | users, customers, session | P1 |
| Catálogo | `GET /`, `GET /catalogo?q=&formato=&pagina=`, `GET /produto/:id` | (repository direto) | products | P1 |
| Carrinho | `GET /carrinho`, `POST /carrinho/:productId`, `POST /carrinho/:productId/remover` | CartService | cart_items, products | P1 |
| Checkout | `GET /checkout`, `POST /checkout` (escolha do gateway) | CheckoutService | orders, order_items, payments, affiliates | P1 |
| Pagamentos | `GET /pagamento/:id`, `GET /api/payments/:id` (polling), `POST /api/payments/:id/simulate` (só staging), `POST /api/payments/:id/retry` | PaymentService | payments, payment_events, orders | P1 |
| Conta | `GET /meus-pedidos`, `GET /meus-livros`, `GET /meus-livros/:productId/download` | DownloadService | orders, order_items, products | P1 |
| Webhook | `POST /api/webhooks/pagsmile` | PaymentService | payments, payment_events, orders, affiliate_commissions | P2 |
| Afiliados | `GET /?ref=codigo`, `POST /afiliados/ativar`, `GET /afiliados/painel` | AffiliateService | affiliates, affiliate_commissions | P2 |
| Admin | `GET /admin/pedidos`, `POST /admin/pedidos/:id/reembolso` | PaymentService | orders, payments, employees, roles | P3 |

**Mesma rota, HTML ou JSON.** Como no carrinho do site da empresa, os formulários funcionam sem JavaScript e, com JavaScript, a mesma rota responde JSON:

```js
// controllers/cartController.js
async function add(req, res) {
  const cart = await services.cart.add(req.session.userId, req.params.productId);
  res.format({
    'application/json': () => res.json({ count: cart.count }),
    'text/html': () => res.redirect('/carrinho'),
  });
}
```

A API JSON completa fica documentada em `openapi/openapi.yaml` e servida em `/api-docs` (Swagger).

## Pipeline de middlewares e segurança

A ordem dos middlewares é parte da segurança. O gateway da empresa mostra a mesma lógica: o JSON é lido antes de tudo (JSON inválido dá 400 mesmo sem token), depois rate limit, depois autenticação, depois rotas e, por fim, 404.

1. `helmet` com CSP rígida: `script-src 'self'`, sem script inline; imagens só do próprio domínio e do QR da Pagsmile.
2. Arquivos estáticos de `public/`.
3. **Rota de webhook com `express.raw`**, montada antes do parser de JSON, para a assinatura HMAC ser calculada sobre o corpo original (eval PAG-08).
4. `express.json({ limit: '32kb' })` e `express.urlencoded({ extended: false, limit: '32kb' })`.
5. Sessão (`express-session` + PostgreSQL), cookie `httpOnly`, `sameSite=lax`, `secure` em produção.
6. Rate limit geral (`express-rate-limit`, cabeçalhos padrão), mais limites menores em `/entrar` e `POST /checkout`.
7. CSRF em todo formulário (`POST`), exceto o webhook, que tem assinatura própria.
8. `affiliateRef`: guarda `?ref=` num cookie `httpOnly` de 30 dias.
9. `res.locals`: usuário logado, contador do carrinho e token CSRF para as views.
10. Rotas: web, API e admin (`requireLogin` + `requirePermission`).
11. `notFound` (404).
12. `errorHandler` (sempre o último).

```js
// src/app.js (resumo)
app.use(security());                                   // 1
app.use(express.static('public', { maxAge: '7d' }));   // 2
app.use('/api/webhooks', express.raw({ type: 'application/json', limit: '32kb' }), webhookRoutes); // 3
app.use(express.json({ limit: '32kb' }));              // 4
app.use(express.urlencoded({ extended: false, limit: '32kb' }));
app.use(sessionMiddleware(pool));                      // 5
app.use(generalLimiter);                               // 6
app.use(csrfProtection);                               // 7
app.use(affiliateRef);                                 // 8
app.use(viewLocals);                                   // 9
app.use(webRoutes);                                    // 10
app.use('/api', apiRoutes);
app.use('/admin', requireLogin, adminRoutes);          // permissão checada em cada rota admin
app.use(notFound);                                     // 11
app.use(errorHandler);                                 // 12
```

**Checklist de segurança por camada**

| Onde | Proteção | Evals |
| --- | --- | --- |
| Navegador | CSP rígida, EJS com `<%= %>`, cookies httpOnly | PAG-27, PAG-43 |
| Entrada | zod em todo body e query, limite de 32 KB, CPF validado | PAG-21 |
| Formulários | token CSRF e `sameSite=lax` | PAG-28 |
| Login | bcrypt, `regenerate()`, mensagem única, rate limit | PAG-43, PAG-44 |
| Rotas internas | perfil `employees` ativo + permissão específica | PAG-45, PAG-46 |
| Dados do cliente | filtro pelo dono em toda consulta | PAG-19, PAG-20 |
| Preço | sempre do banco | PAG-02, PAG-41 |
| Webhook | corpo bruto, HMAC, janela de tempo, idempotência | PAG-07 a PAG-12 |
| Respostas de pagamento | `Cache-Control: no-store` | ARQ-15 |
| Segredos | só no `.env`, logs mascarados | PAG-18 |
| Simulação | rota só existe com `PAYMENT_SIMULATION_ENABLED=true` (padrão `false`), nunca decidida pelo `NODE_ENV` (ADR-021) | PAG-29 |

## Fluxo de pagamento

O checkout grava tudo no banco antes de falar com o gateway, e só uma aprovação confirmada pelo banco libera o e-book. O navegador apenas pergunta o status; ele nunca decide nada.

```mermaid
sequenceDiagram
    autonumber
    participant N as Navegador
    participant A as App (services)
    participant D as PostgreSQL
    participant G as Gateway
    N->>A: POST /checkout + gateway
    A->>D: pedido, itens, Pix pending (COMMIT)
    A->>G: cria Pix (JSF ou Pagsmile)
    G-->>A: id, código Pix, validade
    A->>D: grava id, Pix, expires_at
    A-->>N: página do Pix: QR + copiar
    loop a cada 3 s
        N->>A: GET /api/payments/:id
        A->>D: lê status no banco
    end
    G-->>A: webhook (Pagsmile) ou simulação (JSF): pago
    A->>D: aprova se pending e valor ok; pedido paid; comissão
    A-->>N: approved: libera Meus livros
```

Como cada passo protege o sistema:

- **Passo 2 antes do 3:** o pedido e a tentativa são gravados e a transação fecha antes da chamada HTTP. Se o gateway falhar, o pagamento fica `pending` sem código Pix e o cliente pode tentar de novo (nunca segure transação aberta durante uma chamada externa).
- **Polling:** lê o banco. Para pagamentos Pagsmile ainda pendentes, o service também consulta `/trade/query` no máximo a cada 15 segundos, porque o webhook pode não chegar no ambiente local.
- **Confirmação:** na Pagsmile, chega pelo webhook com assinatura; no Juntos Se Faz, que não envia webhooks, vem do botão "Simular pagamento" (só com `PAYMENT_SIMULATION_ENABLED=true`), que chama `/payments/:id/approve`.
- **Aprovação:** uma única transação aprova o pagamento só se ainda estiver `pending` e com o valor certo, grava o evento, marca o pedido como `paid` e cria a comissão do afiliado, se houver.
- **Pix vencido:** passado `expires_at`, o pagamento vira `expired`, a tela oferece "Gerar novo Pix" e um novo pagamento é criado para o mesmo pedido, em qualquer um dos dois gateways.

## Gateways: contrato, adapters e registro

Os dois gateways ficam atrás de um contrato único (padrão Strategy). O `PaymentService` só conhece esse contrato e nunca sabe se está falando com o Juntos Se Faz ou com a Pagsmile. Cada adapter converte centavos para o formato do gateway e traduz o status de volta para os status internos.

| | Juntos Se Faz | Pagsmile |
| --- | --- | --- |
| Base URL | `https://www.juntosefaz.com.br/gateway/api/v1` | `https://gateway-test.pagsmile.com` |
| Autenticação | `Authorization: Bearer <token>` | `Authorization: Basic base64(app_id:security_key)` |
| Criar Pix | `POST /payments` com `amount` em reais (número) | `POST /trade/pay` com `order_amount` em reais (texto) |
| Consultar | não guarda estado (o banco é a verdade) | `POST /trade/query` |
| Confirmar pagamento | `POST /payments/:id/approve` (simulação) | webhook assinado (`Pagsmile-Signature`) |
| Validade do Pix | sem expiração informada | `expired` em segundos (7200 no sandbox) |
| QR Code | gerado pela app a partir do `pix_code` | `qr_code_url` e `qr_code` |

Tradução de status (feita dentro de cada adapter):

| Status interno | Juntos Se Faz | Pagsmile |
| --- | --- | --- |
| `pending` | `pending` | `PROCESSING` |
| `approved` | `approved`, `confirmed`, `captured` | `SUCCESS` |
| `declined` | `declined`, `failed` | recusa com `refuse_detail` |
| `cancelled` | `cancelled` | `CANCEL` |
| `expired` | `expired` | vencimento calculado por `expires_at` |
| `refunded` | `refunded` | `REFUNDED` |

```js
// src/gateways/PaymentGateway.js — o contrato
/**
 * createPayment({ merchantReference, amountCents, customer }) -> { gatewayPaymentId, status, pixCode, qrUrl, expiresAt }
 * getPayment({ gatewayPaymentId, merchantReference })        -> { status, amountCents }
 * simulate(gatewayPaymentId, outcome)                         -> { status }      // só Juntos Se Faz, só staging
 * verifyWebhook(rawBody, headers)                             -> boolean         // só Pagsmile
 * isConfigured()                                              -> boolean
 * name, label
 */

// src/gateways/PagsmileGateway.js (trecho)
class PagsmileGateway {
  constructor({ baseUrl, appId, securityKey, webhookSecret, notifyUrl, http, clock }) { /* ... */ }
  name = 'pagsmile';
  label = 'Pix via Pagsmile';
  isConfigured() { return Boolean(this.appId && this.securityKey); }

  async createPayment({ merchantReference, amountCents, customer }) {
    const res = await this.http.post('/trade/pay', {
      app_id: this.appId,
      out_trade_no: merchantReference,          // 'estante-<uuid>'
      method: 'PIX',
      order_amount: toReaisString(amountCents), // 3990 -> '39.90'
      order_currency: 'BRL',
      subject: 'Estante Pix',
      buyer_id: customer.id,
      notify_url: this.notifyUrl,
      timestamp: formatTimestamp(this.clock.now()), // 'yyyy-MM-dd HH:mm:ss'
      customer: { name: customer.name, identify: { type: 'CPF', number: customer.cpf } },
    });
    return {
      gatewayPaymentId: res.trade_no,
      status: mapStatus(res.trade_status),      // PROCESSING -> pending
      pixCode: res.qr_code,
      qrUrl: res.qr_code_url,
      expiresAt: addSeconds(this.clock.now(), Number(res.expired)),
    };
  }
}

// src/gateways/registry.js
function createGatewayRegistry(env) {
  const all = {
    juntossefaz: new JuntosSeFazGateway({ ...env.jsf, http: createHttpClient(env.jsf) }),
    pagsmile: new PagsmileGateway({ ...env.pagsmile, http: createHttpClient(env.pagsmile) }),
  };
  return {
    get(name) {
      const g = all[name];
      if (!g) throw new AppError(400, 'Gateway inválido');
      if (!g.isConfigured()) throw new AppError(503, `${g.label} indisponível no momento`);
      return g;
    },
    available: () => Object.values(all).map(g => ({ id: g.name, label: g.label, enabled: g.isConfigured() })),
  };
}
```

O CPF é pedido no checkout, validado e enviado à Pagsmile, mas não é gravado no banco. O `clock` injetado permite testar expiração sem esperar o tempo passar. Para somar um terceiro gateway, basta um novo adapter e uma linha no registro.

Comportamento real observado nos sandboxes (29/11/2026): a Pagsmile devolveu `trade_status: PROCESSING`, `expired: "7200"`, `order_amount` como número na consulta e horários do servidor em UTC; o checkout de testes não simula pagamento. O Juntos Se Faz responde `401 invalid_token` sem token e não guarda estado.

## Erros, logs e configuração

Todo erro vira uma classe conhecida, passa por um único `errorHandler` e chega ao usuário como mensagem amigável; o detalhe técnico fica só no log.

| Classe | HTTP | Quando |
| --- | --- | --- |
| `ValidationError` | 422 | zod recusou a entrada (campos com mensagem por campo) |
| `UnauthorizedError` | 401 | Rota exige login |
| `ForbiddenError` | 403 | Sem permissão, pedido de outro cliente, download sem pagamento |
| `NotFoundError` | 404 | Recurso não existe |
| `ConflictError` | 409 | Transição de status inválida, pagamento pendente já existe |
| `GatewayError` | 502 ou 503 | Gateway recusou, ficou fora ou demorou mais que o timeout |
| (qualquer outro) | 500 | Erro inesperado: mensagem genérica e log completo |

Como o adapter traduz erros do gateway (Juntos Se Faz):

| Gateway respondeu | Vira | Mensagem ao cliente |
| --- | --- | --- |
| 401 `invalid_token` / 503 `sandbox_unavailable` | `GatewayError` 503 + log de configuração | "Pagamento indisponível no momento. Tente o outro método." |
| 422 `invalid_amount` | `GatewayError` 502 + alerta (não deveria acontecer) | "Não foi possível gerar o Pix." |
| 429 | `GatewayError` 503 com `retryAfter` | "Muitas tentativas. Aguarde alguns segundos." |
| timeout (10 s) | `GatewayError` 503; pagamento fica `pending` sem Pix | "Demorou mais que o esperado. Tente gerar o Pix de novo." |

Formato de erro da API JSON:

```json
{ "error": { "code": "validation_error", "message": "Confira os campos destacados.", "fields": { "cpf": "CPF inválido" }, "requestId": "f3c2..." } }
```

**Logs** com `pino` (JSON estruturado): cada requisição ganha um `requestId` que aparece no log e na resposta de erro. O logger mascara `authorization`, `cookie`, `password`, `cpf`, `security_key` e tokens (eval PAG-18). Em desenvolvimento, `pino-pretty` deixa legível.

**Configuração** validada na inicialização: se faltar algo obrigatório, o app nem sobe e diz o que falta.

```js
// src/config/env.js
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32),
  APP_BASE_URL: z.string().url(),
  STORAGE_DIR: z.string().default('storage/private'),
  JSF_API_URL: z.string().url(),
  JSF_API_TOKEN: z.string().optional(),          // vazio = gateway desabilitado no checkout
  PAGSMILE_API_URL: z.string().url(),
  PAGSMILE_APP_ID: z.string().optional(),
  PAGSMILE_SECURITY_KEY: z.string().optional(),
  PAGSMILE_WEBHOOK_SECRET: z.string().optional(),
  AFFILIATE_COOKIE_DAYS: z.coerce.number().default(30),
  // z.coerce.boolean() transformaria o texto 'false' em true; por isso enum + transform
  PAYMENT_SIMULATION_ENABLED: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});
module.exports = schema.parse(process.env);
```

## Infraestrutura: Docker, CI e deploy

Tudo roda no Docker, inclusive testes, lint e `npm install` (ADR-022). São dois arquivos de compose e um `Dockerfile` com dois alvos:

| Arquivo | Para quem | O que faz |
| --- | --- | --- |
| `Dockerfile` alvo `prod` | avaliador (e um deploy futuro) | `npm ci --omit=dev`, código copiado, `USER node`, `HEALTHCHECK`; ao iniciar roda migrations, seed e o app |
| `Dockerfile` alvo `dev` | desenvolvimento | todas as dependências; o código vem montado do computador |
| `docker-compose.yml` | avaliador | `db` (Postgres 16, volume `pgdata`) + `app` (imagem `prod`, volume `ebooks`) |
| `docker-compose.dev.yml` | desenvolvimento | soma-se ao anterior: imagem `dev`, código montado, `node_modules` em volume (binários Linux), banco de testes `estante_test`, Postgres em `127.0.0.1:5433` |
| `Makefile` | desenvolvimento | `make up`, `make test`, `make lint`, `make install p=...`, `make migrate`, `make seed`, `make reset`, `make shell` |

```bash
# avaliador
cp .env.example .env && docker compose up --build      # http://localhost:3000
# desenvolvimento
make up            # app com recarga automática
make test          # testes dentro do container
```

As migrations rodam por um script próprio (`scripts/migrate.js`): aplica os arquivos de `db/migrations/` em ordem, cada um numa transação, e anota o que já rodou na tabela `schema_migrations`.

`GET /api/health` responde `{ app: 'ok', db: 'ok', gateways: { juntossefaz: 'ok', pagsmile: 'configured' } }`, usando o `GET /health` do Juntos Se Faz.

CI com GitHub Actions (`.github/workflows/ci.yml`): a cada push e pull request, roda lint e todos os testes contra um Postgres de verdade. Na CI os gateways são sempre mockados: nenhum teste depende de rede nem de credencial.

Não há deploy público na entrega: o avaliador roda o projeto localmente com a imagem `prod` (decisão do Lucas em 01/12/2026, ADR-020). O caminho fica documentado:

| Deploy (não executado) | Como | Papel |
| --- | --- | --- |
| Render (planejado, ADR-020) | Web Service pelo Dockerfile, Render Postgres, `trust proxy`, health check em `/api/health` | Caminho mais rápido, se um link público for preciso |
| AWS (como pede a vaga) | EC2 rodando o container, RDS para o PostgreSQL, S3 privado para os PDFs (link assinado no download) | Só no README e na entrevista: como o projeto escalaria |

## Estratégia de testes

O projeto segue TDD: os testes de cada funcionalidade são escritos antes do código.

| Nível | O que cobre | Ferramentas | Banco | Rede |
| --- | --- | --- | --- | --- |
| Unitário — domain | Transições de status, dinheiro, comissão, permissões do `Employee` | Jest | não | não |
| Unitário — services | Checkout, aprovação, reembolso, carrinho, com repositories e gateways falsos | Jest | não | não |
| Unitário — adapters | Formato das requisições, mapeamento de status, tradução de erros, HMAC | Jest + `nock` | não | simulada |
| Integração — banco | `CHECK`, `UNIQUE`, índice parcial, concorrência | Jest + `pg` | Postgres de teste | não |
| Integração — rotas | Fluxos completos: cadastro, carrinho, checkout, polling, webhook, admin com 403 | Jest + Supertest | Postgres de teste | simulada |
| Evals | Código sugerido por IA contra falhas conhecidas | `evals/` | — | — |
| Manual | Fluxo nos dois sandboxes reais antes de entregar | navegador | dev | real |

Regras: cada teste de integração é isolado (transação desfeita ou tabelas limpas); nenhum teste automatizado chama gateway real; cobertura de 80% ou mais em `domain/` e `services/`; cada eval aponta para o teste que prova o comportamento.

## Decisões de arquitetura

Os registros completos estão em [decisoes/](decisoes/). Resumo:

| Decisão | Alternativa descartada | Por quê |
| --- | --- | --- |
| Monólito Express em camadas | Microsserviços, front separado (React) | Um deploy, um banco, nada entre serviços para depurar; é o formato do site da empresa |
| Páginas EJS no servidor + melhoria progressiva | SPA com API pura | A vaga pede EJS; funciona sem JavaScript; menos código no prazo |
| Injeção de dependência pelo construtor | `require` direto de banco e axios nos services | Services testáveis com objetos falsos (TDD) |
| Strategy para gateways | `if (gateway === 'pagsmile')` espalhado | Somar ou trocar gateway sem mexer na regra |
| SQL com `pg` e migrations | ORM (Sequelize, Prisma) | A vaga pede SQL; controle total das transações |
| Sessão no servidor (Postgres) | JWT | Logout imediato, cookie httpOnly, combina com EJS |
| Polling + webhook | Só webhook | O Juntos Se Faz não envia webhook; em ambiente local o da Pagsmile não chega |
| Banco como fonte da verdade | Consultar o gateway a cada tela | O gateway da empresa não guarda estado; o banco garante as regras |
| Docker Compose | Postgres instalado na máquina | O avaliador roda com um comando |

Perguntas prováveis na entrevista:

- Por que um monólito e não microsserviços? Quando você separaria?
- Mostre o caminho de uma requisição de checkout, da rota até o banco.
- Como você testa o `PaymentService` sem banco e sem gateway?
- O que acontece se o gateway cair no meio do checkout?
- Por que o webhook é montado antes do `express.json()`?
- Como você adicionaria um terceiro gateway?
- Como isso rodaria na AWS? (EC2, RDS, S3 com link assinado)
- Por que o site da empresa e o seu projeto usam CSP sem script inline?
