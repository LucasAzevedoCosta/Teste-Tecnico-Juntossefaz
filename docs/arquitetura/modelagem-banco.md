# Modelagem do banco de dados — Estante Pix

Atualizado em 30/11/2026 · Autor: Lucas

## Visão geral

O banco tem 15 tabelas de negócio em PostgreSQL 16 (mais a tabela `session` do login). As regras centrais: **o carrinho vira um pedido com vários itens; um pedido pode ter várias tentativas de pagamento, mas só uma pendente por vez; e o afiliado só ganha comissão quando o pedido é pago**. Cada tentativa usa um dos dois gateways (Juntos Se Faz ou Pagsmile), e cada mudança de status fica registrada. O próprio banco garante as regras de dinheiro e de status com `CHECK`, `UNIQUE` e índice parcial, além do código.

```mermaid
erDiagram
    customers ||--o{ cart_items : "monta"
    products  ||--o{ cart_items : "está em"
    customers ||--o{ orders : "faz"
    affiliates |o--o{ orders : "indica"
    orders ||--|{ order_items : "tem"
    products ||--o{ order_items : "vendido em"
    orders ||--o{ payments : "tentativas"
    payments ||--o{ payment_events : "histórico"
    orders ||--o| affiliate_commissions : "gera"
    affiliates ||--o{ affiliate_commissions : "recebe"

    customers { uuid user_id PK "FK users" bool accepts_marketing }
    affiliates { uuid user_id PK "FK users" varchar code UK int commission_bps varchar status }
    products { uuid id PK int price_cents text file_key bool active }
    cart_items { uuid user_id PK "FK customers" uuid product_id PK "FK products" timestamptz added_at }
    orders { uuid id PK uuid user_id FK uuid affiliate_id FK int amount_cents varchar status timestamptz paid_at }
    order_items { uuid order_id PK uuid product_id PK int unit_price_cents varchar title }
    payments { uuid id PK uuid order_id FK varchar gateway varchar merchant_reference UK varchar gateway_payment_id varchar status int amount_cents timestamptz expires_at }
    payment_events { bigint id PK uuid payment_id FK varchar event_key UK varchar from_status varchar to_status }
    affiliate_commissions { uuid id PK uuid affiliate_id FK uuid order_id UK int amount_cents varchar status timestamptz available_at }
```

O cliente monta o carrinho (`cart_items`); no checkout, o carrinho vira um pedido (`orders`) com seus itens (`order_items`), e o pedido ganha tentativas de pagamento (`payments`) com histórico (`payment_events`). Se o cliente chegou por um link de afiliado, o pedido guarda o afiliado; quando o pedido é pago, nasce uma comissão (`affiliate_commissions`). Todas as pessoas partem de uma tabela base, `users`, e ganham perfis de cliente, afiliado ou funcionário; funcionários têm papéis e permissões (próxima seção).

Princípios:

- Dinheiro sempre em centavos inteiros (`INTEGER`), nunca `float` ou `numeric` em reais.
- O banco é a fonte da verdade do status, porque o gateway Juntos Se Faz em staging não guarda estado.
- Datas em `TIMESTAMPTZ`, calculadas pela aplicação; o servidor da Pagsmile usa UTC.
- IDs em `UUID` (`gen_random_uuid()`), que não expõem a quantidade de pedidos na URL.
- Nenhum dado pessoal sensível (CPF, dados bancários) é guardado.

## Usuários, perfis e permissões

`users` é a tabela base (a "classe master"), com o que toda pessoa tem: nome, e-mail, senha e situação da conta. Cada perfil fica numa tabela própria que usa o mesmo id: `customers`, `affiliates` e `employees`. Só funcionários têm papéis (`roles`), e cada papel libera um conjunto de permissões (`permissions`).

```mermaid
erDiagram
    users ||--o| customers : "é (perfil)"
    users ||--o| affiliates : "é (perfil)"
    users ||--o| employees : "é (perfil)"
    employees ||--o{ employee_roles : "recebe"
    roles ||--o{ employee_roles : "atribuído em"
    roles ||--o{ role_permissions : "libera"
    permissions ||--o{ role_permissions : "liberada por"

    users { uuid id PK varchar name varchar email UK text password_hash varchar status timestamptz last_login_at }
    customers { uuid user_id PK bool accepts_marketing }
    affiliates { uuid user_id PK varchar code UK int commission_bps varchar status }
    employees { uuid user_id PK varchar job_title date hired_at varchar status }
    roles { smallint id PK varchar name UK text description }
    permissions { smallint id PK varchar code UK text description }
    role_permissions { smallint role_id PK smallint permission_id PK }
    employee_roles { uuid employee_id PK smallint role_id PK uuid granted_by timestamptz granted_at }
```

Os perfis podem coexistir: a mesma pessoa pode comprar (`customers`), divulgar links (`affiliates`) e trabalhar na empresa (`employees`), com um único login. É assim no site da empresa, onde a mesma conta acessa compras e links de afiliado.

**Por que uma tabela por perfil** (e não uma coluna `type` em `users`):

- Cada perfil tem seus próprios campos (código de afiliado, cargo do funcionário) sem colunas vazias para os outros.
- As chaves estrangeiras ficam precisas: carrinho e pedidos apontam para `customers`, comissões para `affiliates`, papéis para `employees`. O banco impede, por exemplo, dar um papel a quem não é funcionário.
- Uma pessoa pode ter vários perfis ao mesmo tempo, o que uma coluna `type` única não permite.

**Papéis e permissões iniciais** (seed). O código sempre pergunta pela permissão, nunca pelo nome do papel, para que um papel possa mudar sem alterar código.

| Permissão | O que libera | admin | suporte | financeiro | catalogo |
| --- | --- | --- | --- | --- | --- |
| `products:write` | Criar, editar e desativar e-books | sim | — | — | sim |
| `orders:read` | Ver pedidos e pagamentos de qualquer cliente | sim | sim | sim | — |
| `customers:read` | Ver dados de clientes | sim | sim | — | — |
| `orders:refund` | Reembolsar pedido | sim | — | sim | — |
| `affiliates:manage` | Aprovar, suspender e mudar taxa de afiliado | sim | — | sim | — |
| `commissions:pay` | Marcar comissão como paga | sim | — | sim | — |
| `employees:manage` | Cadastrar funcionários e dar papéis | sim | — | — | — |

**Classes no código** (`src/domain/`). `User` é a classe base; `Customer`, `Affiliate` e `Employee` herdam dela. A mesma pessoa vira um objeto diferente conforme a área: na loja é carregada como `Customer`, no painel de afiliado como `Affiliate`, no painel interno como `Employee`.

```js
// src/domain/User.js
class User {
  constructor({ id, name, email, status }) {
    this.id = id;
    this.name = name;
    this.email = email;
    this.status = status;            // 'active' | 'blocked'
  }
  isActive() { return this.status === 'active'; }
  // password_hash nunca entra no objeto: só o repositório de autenticação lê essa coluna
}

// src/domain/Customer.js
class Customer extends User {
  constructor(data) {
    super(data);
    this.acceptsMarketing = data.acceptsMarketing;
  }
  canBuy() { return this.isActive(); }
}

// src/domain/Affiliate.js
class Affiliate extends User {
  constructor(data) {
    super(data);
    this.code = data.code;
    this.commissionBps = data.commissionBps;      // 1000 = 10%
    this.affiliateStatus = data.affiliateStatus;  // 'active' | 'suspended'
  }
  referralLink(baseUrl) { return `${baseUrl}/?ref=${this.code}`; }
  commissionFor(amountCents) { return Math.floor((amountCents * this.commissionBps) / 10000); }
  canEarn() { return this.isActive() && this.affiliateStatus === 'active'; }
}

// src/domain/Employee.js
class Employee extends User {
  constructor(data) {
    super(data);
    this.jobTitle = data.jobTitle;
    this.employeeStatus = data.employeeStatus;    // 'active' | 'inactive'
    this.roles = data.roles ?? [];                // ['suporte', 'financeiro']
    this.permissions = new Set(data.permissions ?? []);
  }
  hasRole(name) { return this.roles.includes(name); }
  can(permission) {
    return this.isActive() && this.employeeStatus === 'active' && this.permissions.has(permission);
  }
}
```

**Checagem de permissão nas rotas internas**

```js
// src/middlewares/requirePermission.js
const requirePermission = (permission) => async (req, res, next) => {
  const employee = await employeesRepo.findWithPermissions(req.session.userId); // null se não for funcionário
  if (!employee || !employee.can(permission)) {
    return res.status(403).render('errors/403');
  }
  req.employee = employee;
  next();
};

// uso
router.post('/admin/pedidos/:id/reembolso', requireLogin, requirePermission('orders:refund'), refundController);
```

As permissões são lidas do banco a cada requisição interna (ou guardadas na sessão por poucos minutos), para que remover um papel ou desativar um funcionário valha na hora.

## Dicionário de dados

Todas as tabelas têm `created_at` e `updated_at` (`TIMESTAMPTZ`, padrão `now()`), exceto as que nunca mudam: `payment_events` e as tabelas de ligação (`role_permissions`, `employee_roles`, `cart_items`, `order_items`).

### users — base de todas as pessoas

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| id | UUID | PK, `gen_random_uuid()` | Identificador, reaproveitado por todos os perfis |
| name | VARCHAR(120) | NOT NULL | Nome exibido |
| email | VARCHAR(160) | NOT NULL, único por `lower(email)` | Login; sem diferença de maiúsculas |
| password\_hash | TEXT | NOT NULL | Hash bcrypt; a senha nunca é guardada |
| status | VARCHAR(20) | NOT NULL, padrão `active`, `active` ou `blocked` | Conta bloqueada não entra em nenhum perfil |
| last\_login\_at | TIMESTAMPTZ |  | Último login |

### customers — perfil de cliente

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| user\_id | UUID | PK, FK `users` | O mesmo id do usuário |
| accepts\_marketing | BOOLEAN | NOT NULL, padrão `false` | Aceita receber novidades (LGPD: só com consentimento) |

Criado automaticamente no cadastro da loja. Carrinho e pedidos apontam para esta tabela.

### employees — perfil de funcionário

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| user\_id | UUID | PK, FK `users` | O mesmo id do usuário |
| job\_title | VARCHAR(80) | NOT NULL | Cargo (ex.: Analista de Suporte) |
| hired\_at | DATE |  | Data de contratação |
| status | VARCHAR(20) | NOT NULL, padrão `active`, `active` ou `inactive` | Funcionário inativo perde todas as permissões, mas mantém o histórico |

### roles — papéis de funcionário

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| id | SMALLSERIAL | PK | Identificador |
| name | VARCHAR(40) | NOT NULL, único | `admin`, `suporte`, `financeiro`, `catalogo` |
| description | TEXT |  | Para que serve o papel |

### permissions — permissões

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| id | SMALLSERIAL | PK | Identificador |
| code | VARCHAR(60) | NOT NULL, único, formato `recurso:acao` | Ex.: `orders:refund`; é o que o código verifica |
| description | TEXT |  | O que a permissão libera |

### role\_permissions — permissões de cada papel

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| role\_id | SMALLINT | PK (com `permission_id`), FK `roles` | Papel |
| permission\_id | SMALLINT | PK (com `role_id`), FK `permissions` | Permissão liberada |

### employee\_roles — papéis de cada funcionário

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| employee\_id | UUID | PK (com `role_id`), FK `employees` | Funcionário |
| role\_id | SMALLINT | PK (com `employee_id`), FK `roles` | Papel recebido |
| granted\_by | UUID | FK `employees` | Quem deu o papel (auditoria) |
| granted\_at | TIMESTAMPTZ | NOT NULL, padrão `now()` | Quando |

Um funcionário pode ter vários papéis; as permissões dele são a união das permissões desses papéis.

### products — catálogo de e-books

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| id | UUID | PK | Identificador (usado na URL) |
| title | VARCHAR(200) | NOT NULL | Título |
| author | VARCHAR(120) |  | Autor |
| format | VARCHAR(20) | NOT NULL, `ebook`, `livro`, `guia` ou `apostila` | Formato, como no site da empresa |
| category | VARCHAR(60) |  | Categoria para filtro |
| description | TEXT |  | Descrição |
| price\_cents | INTEGER | NOT NULL, maior que 0 | Preço atual em centavos |
| cover\_url | TEXT |  | Imagem da capa |
| file\_key | TEXT | NOT NULL | Caminho do arquivo em pasta privada, fora de `/public` |
| active | BOOLEAN | NOT NULL, padrão `true` | Inativo some do catálogo, mas continua nos pedidos antigos |

### orders — pedidos (um ou mais itens)

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| id | UUID | PK | Identificador |
| user\_id | UUID | NOT NULL, FK `customers` | Comprador (precisa ter perfil de cliente) |
| affiliate\_id | UUID | FK `affiliates(user_id)`, opcional | Afiliado que indicou a compra (último clique, cookie de 30 dias) |
| amount\_cents | INTEGER | NOT NULL, maior que 0 | Soma dos `order_items.unit_price_cents`, calculada na criação |
| currency | CHAR(3) | NOT NULL, padrão `BRL` | Moeda |
| status | VARCHAR(20) | NOT NULL, padrão `pending`, `pending`, `paid`, `cancelled` ou `refunded` | Situação do pedido |
| paid\_at | TIMESTAMPTZ | obrigatório quando `status = 'paid'` | Quando um pagamento foi aprovado |

### order\_items — itens do pedido

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| order\_id | UUID | PK (com `product_id`), FK `orders` | Pedido |
| product\_id | UUID | PK (com `order_id`), FK `products` | E-book; o mesmo e-book não se repete no pedido |
| unit\_price\_cents | INTEGER | NOT NULL, maior que 0 | Preço copiado do produto no checkout (congelado) |
| title | VARCHAR(200) | NOT NULL | Título copiado, para o pedido não mudar se o produto for renomeado |

Produto digital não tem quantidade: cada e-book entra uma vez, como no site da empresa, onde o botão vira "No carrinho".

### payments — tentativas de pagamento

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| id | UUID | PK | Identificador |
| order\_id | UUID | NOT NULL, FK `orders` | Pedido pago por esta tentativa |
| gateway | VARCHAR(20) | NOT NULL, `juntossefaz` ou `pagsmile` | Gateway escolhido no checkout |
| merchant\_reference | VARCHAR(64) | NOT NULL, único | Nosso identificador `estante-<uuid>`: `reference` no Juntos Se Faz, `out_trade_no` na Pagsmile |
| gateway\_payment\_id | VARCHAR(100) | único junto com `gateway` | Id devolvido: `id` no Juntos Se Faz, `trade_no` na Pagsmile |
| method | VARCHAR(20) | NOT NULL, padrão `pix` | Forma de pagamento |
| status | VARCHAR(20) | NOT NULL, padrão `pending`; `pending`, `approved`, `declined`, `cancelled`, `expired` ou `refunded`; só um `pending` por pedido | Status interno (já traduzido do gateway) |
| amount\_cents | INTEGER | NOT NULL, maior que 0 | Valor cobrado, conferido na aprovação |
| currency | CHAR(3) | NOT NULL, padrão `BRL` | Moeda, conferida na aprovação |
| pix\_code | TEXT |  | Código Pix copia e cola; o QR é gerado na hora a partir dele |
| pix\_qr\_url | TEXT |  | URL da imagem do QR (só Pagsmile) |
| expires\_at | TIMESTAMPTZ |  | Vencimento: Pagsmile = agora + `expired` (7200 s no sandbox) |
| approved\_at | TIMESTAMPTZ |  | Momento da aprovação |
| gateway\_response | JSONB |  | Resposta do gateway sem CPF, e-mail ou dados bancários |

### payment\_events — histórico de status

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| id | BIGSERIAL | PK | Sequencial (ordem dos eventos) |
| payment\_id | UUID | NOT NULL, FK `payments` | Pagamento afetado |
| event\_key | VARCHAR(150) | NOT NULL, único | Chave de idempotência, ex.: `pagsmile:<trade_no>:SUCCESS` |
| source | VARCHAR(20) | NOT NULL, `api`, `webhook`, `polling` ou `simulation` | Origem da mudança |
| gateway\_status | VARCHAR(30) |  | Status bruto do gateway (`PROCESSING`, `approved`...) |
| from\_status | VARCHAR(20) |  | Status interno anterior |
| to\_status | VARCHAR(20) | NOT NULL | Status interno novo |
| amount\_cents | INTEGER |  | Valor informado pelo gateway no evento |

### cart\_items — carrinho

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| user\_id | UUID | PK (com `product_id`), FK `customers` | Dono do carrinho |
| product\_id | UUID | PK (com `user_id`), FK `products` | E-book no carrinho; não se repete |
| added\_at | TIMESTAMPTZ | NOT NULL, padrão `now()` | Quando foi adicionado |

O carrinho não guarda preço: o preço é lido do produto no checkout (PAG-02). Visitante sem login guarda o carrinho na sessão e ele é copiado para `cart_items` no login.

### affiliates — afiliados

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| user\_id | UUID | PK, FK `users` | O mesmo id do usuário; uma pessoa tem no máximo um perfil de afiliado |
| code | VARCHAR(20) | NOT NULL, único, só letras minúsculas, números e hífen | Código do link: `/?ref=codigo` |
| commission\_bps | INTEGER | NOT NULL, padrão 1000, entre 0 e 5000 | Comissão em pontos-base: 1000 = 10% |
| status | VARCHAR(20) | NOT NULL, padrão `active`, `active` ou `suspended` | Afiliado suspenso não gera comissão nova |

### affiliate\_commissions — comissões

| Coluna | Tipo | Restrições | Descrição |
| --- | --- | --- | --- |
| id | UUID | PK | Identificador |
| affiliate\_id | UUID | NOT NULL, FK `affiliates(user_id)` | Quem recebe |
| order\_id | UUID | NOT NULL, único, FK `orders` | Pedido de origem; no máximo uma comissão por pedido |
| base\_cents | INTEGER | NOT NULL, maior que 0 | Valor do pedido usado no cálculo |
| commission\_bps | INTEGER | NOT NULL | Taxa copiada do afiliado no momento da venda |
| amount\_cents | INTEGER | NOT NULL, maior ou igual a 0 | `base_cents * commission_bps / 10000`, arredondado para baixo |
| status | VARCHAR(20) | NOT NULL, padrão `pending`; `pending`, `available`, `paid` ou `cancelled` | Situação da comissão |
| available\_at | TIMESTAMPTZ | NOT NULL | Quando pode ser liberada: pagamento + 7 dias (prazo de arrependimento do CDC) |
| paid\_by | UUID | FK `employees` | Funcionário que marcou como paga (permissão `commissions:pay`) |

### session — sessões de login (infraestrutura)

Criada pela biblioteca `connect-pg-simple` (opção `createTableIfMissing: true`); não é tabela de negócio e não aparece no diagrama.

| Coluna | Tipo | Descrição |
| --- | --- | --- |
| sid | VARCHAR | PK: id da sessão, o mesmo valor do cookie (assinado) |
| sess | JSON | Dados da sessão: `userId`, carrinho de visitante, token CSRF |
| expire | TIMESTAMP(6) | Vencimento; sessões vencidas são apagadas pela biblioteca |

**Índices**

| Índice | Tabela | Para quê |
| --- | --- | --- |
| `users_email_unique` em `lower(email)` | users | Login e e-mail único |
| PK `user_id` | customers, affiliates, employees | Um perfil de cada tipo por pessoa |
| `roles.name` e `permissions.code` únicos | roles, permissions | Achar papel e permissão pelo nome |
| PK `(employee_id, role_id)` | employee\_roles | Papéis do funcionário, sem repetir |
| PK `(role_id, permission_id)` | role\_permissions | Permissões do papel, sem repetir |
| `products_active_title` em `(active, title)` | products | Catálogo e busca |
| PK `(user_id, product_id)` | cart\_items | Carrinho do cliente, sem item repetido |
| `orders_user_created` em `(user_id, created_at DESC)` | orders | "Meus pedidos" |
| `orders_affiliate` em `affiliate_id` | orders | Vendas de cada afiliado |
| PK `(order_id, product_id)` | order\_items | Itens do pedido |
| `order_items_product` em `product_id` | order\_items | "Meus livros" e autorização de download |
| `payments_one_pending_per_order` em `order_id` onde `status = 'pending'` | payments | Barra clique duplo |
| `payments_order` em `order_id` | payments | Tentativas de um pedido |
| `payment_events_payment` em `(payment_id, created_at)` | payment\_events | Linha do tempo do pagamento |
| `affiliates.code` único | affiliates | Achar o afiliado pelo link |
| `commissions_affiliate_status` em `(affiliate_id, status)` | affiliate\_commissions | Painel do afiliado |

## Ciclo de vida dos status

O status do pagamento e o do pedido são separados: o pedido só vira `paid` quando um pagamento vira `approved`, e qualquer outro desfecho do pagamento deixa o pedido `pending`.

```mermaid
stateDiagram-v2
    direction LR
    state "Pagamento (payments.status)" as P {
        [*] --> pending: Pix criado
        pending --> approved: pago e valor confere
        pending --> declined: recusado pelo gateway
        pending --> cancelled: cliente cancelou
        pending --> expired: passou de expires_at
        approved --> refunded: valor devolvido
    }
    state "Pedido (orders.status)" as O {
        [*] --> o_pending: checkout
        o_pending --> paid: 1 pagamento approved
        o_pending --> o_cancelled: cancelado sem pagar
        paid --> o_refunded: reembolso
    }
```

Só as setas do diagrama são permitidas; qualquer outra transição devolve 409 (eval PAG-05). As transições de pagamento acontecem por consulta ao gateway, webhook verificado ou simulação em staging, nunca pelo front-end (PAG-13).

**Tradução dos status dos gateways** (feita dentro de cada adapter):

| Status interno | Juntos Se Faz | Pagsmile |
| --- | --- | --- |
| `pending` | `pending` | `PROCESSING` |
| `approved` | `approved`, `confirmed`, `captured` | `SUCCESS` |
| `declined` | `declined`, `failed` | recusa com `refuse_detail` |
| `cancelled` | `cancelled` | `CANCEL` |
| `expired` | `expired` | vencimento calculado por `expires_at` |
| `refunded` | `refunded` | `REFUNDED` |

Status desconhecido mantém `pending` e gera log de aviso (PAG-14).

**Status da comissão do afiliado** (`affiliate_commissions.status`)

A comissão nasce junto com o pedido pago e só fica disponível depois do prazo de arrependimento de 7 dias do CDC, porque um reembolso nesse prazo a cancela.

| De | Para | Quando |
| --- | --- | --- |
| (nenhum) | `pending` | Pedido com `affiliate_id` vira `paid` e o afiliado está `active` |
| `pending` | `available` | `available_at` (pagamento + 7 dias) já passou |
| `available` | `paid` | Repasse feito ao afiliado (fora do escopo do desafio; só marca) |
| `pending` ou `available` | `cancelled` | Pedido reembolsado |

Comissão `paid` não volta atrás; um reembolso depois disso vira ajuste manual, fora do escopo.

## Script SQL completo

Este é o conteúdo da migration inicial (`db/migrations/001_initial.sql`). Um trigger mantém `updated_at` atualizado sozinho, para o código não precisar lembrar.

```sql
-- 001_initial.sql — PostgreSQL 16 (gen_random_uuid() é nativo desde o 13)

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ===== Pessoas: base + perfis =====
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(160) NOT NULL,
  password_hash TEXT NOT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
  last_login_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE customers (
  user_id           UUID PRIMARY KEY REFERENCES users(id),
  accepts_marketing BOOLEAN NOT NULL DEFAULT false,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE affiliates (
  user_id        UUID PRIMARY KEY REFERENCES users(id),
  code           VARCHAR(20) NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9-]{3,20}$'),
  commission_bps INTEGER NOT NULL DEFAULT 1000 CHECK (commission_bps BETWEEN 0 AND 5000),
  status         VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE employees (
  user_id    UUID PRIMARY KEY REFERENCES users(id),
  job_title  VARCHAR(80) NOT NULL,
  hired_at   DATE,
  status     VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===== Papéis e permissões (só funcionários) =====
CREATE TABLE roles (
  id          SMALLSERIAL PRIMARY KEY,
  name        VARCHAR(40) NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE permissions (
  id          SMALLSERIAL PRIMARY KEY,
  code        VARCHAR(60) NOT NULL UNIQUE CHECK (code ~ '^[a-z_]+:[a-z_]+$'),
  description TEXT
);

CREATE TABLE role_permissions (
  role_id       SMALLINT NOT NULL REFERENCES roles(id),
  permission_id SMALLINT NOT NULL REFERENCES permissions(id),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE employee_roles (
  employee_id UUID NOT NULL REFERENCES employees(user_id),
  role_id     SMALLINT NOT NULL REFERENCES roles(id),
  granted_by  UUID REFERENCES employees(user_id),
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (employee_id, role_id)
);

-- ===== Catálogo e compras =====
CREATE TABLE products (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       VARCHAR(200) NOT NULL,
  author      VARCHAR(120),
  format      VARCHAR(20) NOT NULL CHECK (format IN ('ebook', 'livro', 'guia', 'apostila')),
  category    VARCHAR(60),
  description TEXT,
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  cover_url   TEXT,
  file_key    TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX products_active_title ON products (active, title);

CREATE TABLE cart_items (
  user_id    UUID NOT NULL REFERENCES customers(user_id),
  product_id UUID NOT NULL REFERENCES products(id),
  added_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE orders (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES customers(user_id),
  affiliate_id UUID REFERENCES affiliates(user_id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency     CHAR(3) NOT NULL DEFAULT 'BRL',
  status       VARCHAR(20) NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'paid', 'cancelled', 'refunded')),
  paid_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (status <> 'paid' OR paid_at IS NOT NULL),
  CHECK (affiliate_id IS NULL OR affiliate_id <> user_id)    -- sem autoindicação
);
CREATE INDEX orders_user_created ON orders (user_id, created_at DESC);
CREATE INDEX orders_affiliate ON orders (affiliate_id) WHERE affiliate_id IS NOT NULL;

CREATE TABLE order_items (
  order_id         UUID NOT NULL REFERENCES orders(id),
  product_id       UUID NOT NULL REFERENCES products(id),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents > 0),
  title            VARCHAR(200) NOT NULL,
  PRIMARY KEY (order_id, product_id)
);
CREATE INDEX order_items_product ON order_items (product_id);

-- ===== Pagamentos =====
CREATE TABLE payments (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           UUID NOT NULL REFERENCES orders(id),
  gateway            VARCHAR(20) NOT NULL CHECK (gateway IN ('juntossefaz', 'pagsmile')),
  merchant_reference VARCHAR(64) NOT NULL UNIQUE,
  gateway_payment_id VARCHAR(100),
  method             VARCHAR(20) NOT NULL DEFAULT 'pix',
  status             VARCHAR(20) NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'approved', 'declined', 'cancelled', 'expired', 'refunded')),
  amount_cents       INTEGER NOT NULL CHECK (amount_cents > 0),
  currency           CHAR(3) NOT NULL DEFAULT 'BRL',
  pix_code           TEXT,
  pix_qr_url         TEXT,
  expires_at         TIMESTAMPTZ,
  approved_at        TIMESTAMPTZ,
  gateway_response   JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (gateway, gateway_payment_id),
  CHECK (status <> 'approved' OR approved_at IS NOT NULL)
);
CREATE UNIQUE INDEX payments_one_pending_per_order ON payments (order_id) WHERE status = 'pending';
CREATE INDEX payments_order ON payments (order_id);

CREATE TABLE payment_events (
  id             BIGSERIAL PRIMARY KEY,
  payment_id     UUID NOT NULL REFERENCES payments(id),
  event_key      VARCHAR(150) NOT NULL UNIQUE,
  source         VARCHAR(20) NOT NULL CHECK (source IN ('api', 'webhook', 'polling', 'simulation')),
  gateway_status VARCHAR(30),
  from_status    VARCHAR(20),
  to_status      VARCHAR(20) NOT NULL,
  amount_cents   INTEGER,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX payment_events_payment ON payment_events (payment_id, created_at);

-- ===== Comissões =====
CREATE TABLE affiliate_commissions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id   UUID NOT NULL REFERENCES affiliates(user_id),
  order_id       UUID NOT NULL UNIQUE REFERENCES orders(id),
  base_cents     INTEGER NOT NULL CHECK (base_cents > 0),
  commission_bps INTEGER NOT NULL CHECK (commission_bps BETWEEN 0 AND 5000),
  amount_cents   INTEGER NOT NULL CHECK (amount_cents >= 0),
  status         VARCHAR(20) NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'available', 'paid', 'cancelled')),
  available_at   TIMESTAMPTZ NOT NULL,
  paid_by        UUID REFERENCES employees(user_id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX commissions_affiliate_status ON affiliate_commissions (affiliate_id, status);

-- ===== updated_at automático =====
CREATE TRIGGER users_updated_at       BEFORE UPDATE ON users                 FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER customers_updated_at   BEFORE UPDATE ON customers             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER affiliates_updated_at  BEFORE UPDATE ON affiliates            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER employees_updated_at   BEFORE UPDATE ON employees             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER products_updated_at    BEFORE UPDATE ON products              FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER orders_updated_at      BEFORE UPDATE ON orders                FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payments_updated_at    BEFORE UPDATE ON payments              FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER commissions_updated_at BEFORE UPDATE ON affiliate_commissions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- a tabela session é criada pelo connect-pg-simple (createTableIfMissing: true)
```

As chaves estrangeiras não usam `ON DELETE CASCADE` de propósito: pedidos e pagamentos são registro financeiro e não devem sumir junto com um usuário ou produto. Produto sai do catálogo com `active = false`.

## Consultas principais

Toda consulta usa parâmetros (`$1`, `$2`), nunca texto concatenado (eval PAG-26). As três primeiras são as que mais caem na entrevista.

> Nos blocos com vários comandos, os parâmetros (`$1`, `$2`...) seguem a ordem do bloco para facilitar a leitura. No código, cada comando tem sua própria numeração começando em `$1`. Todas as consultas deste documento foram validadas com `PREPARE` contra o esquema da migration em PostgreSQL 16.

**1. Checkout: carrinho vira pedido e tentativa de pagamento** (preço vem do banco, PAG-02)

```sql
BEGIN;
-- $2 = affiliate_id do cookie, já validado (ativo e não é o próprio comprador) ou NULL
INSERT INTO orders (user_id, affiliate_id, amount_cents)
SELECT $1, $2, SUM(p.price_cents)
  FROM cart_items c JOIN products p ON p.id = c.product_id AND p.active
 WHERE c.user_id = $1
HAVING COUNT(*) > 0                     -- carrinho vazio: nenhum pedido
RETURNING id, amount_cents;

INSERT INTO order_items (order_id, product_id, unit_price_cents, title)
SELECT $3, p.id, p.price_cents, p.title
  FROM cart_items c JOIN products p ON p.id = c.product_id AND p.active
 WHERE c.user_id = $1;

INSERT INTO payments (order_id, gateway, merchant_reference, amount_cents)
VALUES ($3, $4, 'estante-' || gen_random_uuid(), $5)
RETURNING id, merchant_reference;

DELETE FROM cart_items WHERE user_id = $1;
COMMIT;
-- só depois do COMMIT chama o gateway (nunca segure a transação durante uma chamada HTTP)
-- e grava a resposta:
UPDATE payments
   SET gateway_payment_id = $6, pix_code = $7, pix_qr_url = $8, expires_at = $9, gateway_response = $10
 WHERE id = $11;
```

Antes do checkout, o código remove do carrinho e-books inativos ou que o cliente já comprou, e avisa na tela. Se o pedido já tiver um pagamento pendente, o índice parcial recusa o segundo `INSERT` em `payments` (erro 23505), e o código devolve o pagamento pendente existente (PAG-03). Para tentar de novo um pedido já criado (Pix vencido), só o `INSERT` em `payments` é repetido, com o `amount_cents` do pedido.

**2. Aprovar com segurança** (corrida, valor e idempotência: PAG-06, PAG-11, PAG-35)

```sql
BEGIN;
UPDATE payments
   SET status = 'approved', approved_at = now()
 WHERE id = $1 AND status = 'pending'
   AND amount_cents = $2 AND currency = 'BRL'
RETURNING order_id;                 -- 0 linhas: já processado ou valor divergente

INSERT INTO payment_events (payment_id, event_key, source, gateway_status, from_status, to_status, amount_cents)
VALUES ($1, $3, $4, $5, 'pending', 'approved', $2)
ON CONFLICT (event_key) DO NOTHING;

UPDATE orders SET status = 'paid', paid_at = now()
 WHERE id = $6 AND status = 'pending';

-- comissão do afiliado, só se o pedido tiver afiliado ativo (inteiro, arredonda para baixo)
INSERT INTO affiliate_commissions (affiliate_id, order_id, base_cents, commission_bps, amount_cents, available_at)
SELECT a.user_id, o.id, o.amount_cents, a.commission_bps,
       (o.amount_cents * a.commission_bps) / 10000,
       now() + interval '7 days'
  FROM orders o JOIN affiliates a ON a.user_id = o.affiliate_id AND a.status = 'active'
 WHERE o.id = $6 AND o.status = 'paid' AND o.affiliate_id <> o.user_id
ON CONFLICT (order_id) DO NOTHING;
COMMIT;
```

Se o `UPDATE` de `payments` voltar 0 linhas, o código dá `ROLLBACK` e verifica o motivo: se o status já é `approved`, é webhook repetido (ignora); se o valor não bate, registra alerta e não libera o produto.

**3. Marcar Pix vencidos** (rodar no polling ou ao abrir a tela do pedido, PAG-24)

```sql
UPDATE payments SET status = 'expired'
 WHERE status = 'pending' AND expires_at < now()
RETURNING id, order_id;
```

**4. Status para a tela do Pix** (só o dono vê, PAG-19)

```sql
SELECT pay.id, pay.status, pay.gateway, pay.pix_code, pay.pix_qr_url, pay.expires_at, o.status AS order_status
  FROM payments pay JOIN orders o ON o.id = pay.order_id
 WHERE pay.id = $1 AND o.user_id = $2;   -- outro usuário: 0 linhas, a rota devolve 404
```

**5. Meus pedidos** (todas as tentativas, mais recentes primeiro)

```sql
SELECT o.id, o.status, o.amount_cents, o.created_at,
       (SELECT string_agg(i.title, ', ') FROM order_items i WHERE i.order_id = o.id) AS titles,
       pay.gateway, pay.status AS payment_status
  FROM orders o
  LEFT JOIN LATERAL (
    SELECT gateway, status FROM payments
     WHERE order_id = o.id ORDER BY created_at DESC LIMIT 1
  ) pay ON true
 WHERE o.user_id = $1
 ORDER BY o.created_at DESC;
```

**6. Meus livros e autorização de download** (PAG-20)

```sql
-- lista
SELECT DISTINCT ON (p.id) p.id, p.title, p.author, p.cover_url, o.paid_at
  FROM orders o
  JOIN order_items i ON i.order_id = o.id
  JOIN products p ON p.id = i.product_id
 WHERE o.user_id = $1 AND o.status = 'paid'
 ORDER BY p.id, o.paid_at DESC;

-- antes de enviar o arquivo
SELECT p.file_key
  FROM orders o
  JOIN order_items i ON i.order_id = o.id
  JOIN products p ON p.id = i.product_id
 WHERE o.user_id = $1 AND p.id = $2 AND o.status = 'paid'
 LIMIT 1;                               -- 0 linhas: a rota devolve 403
```

**7. Carrinho**

```sql
-- adicionar (sem duplicar; recusa e-book já comprado)
INSERT INTO cart_items (user_id, product_id)
SELECT $1, p.id FROM products p
 WHERE p.id = $2 AND p.active
   AND NOT EXISTS (
     SELECT 1 FROM orders o JOIN order_items i ON i.order_id = o.id
      WHERE o.user_id = $1 AND o.status = 'paid' AND i.product_id = p.id)
ON CONFLICT DO NOTHING;

-- mostrar com preço atual e total
SELECT p.id, p.title, p.price_cents, SUM(p.price_cents) OVER () AS total_cents
  FROM cart_items c JOIN products p ON p.id = c.product_id AND p.active
 WHERE c.user_id = $1
 ORDER BY c.added_at;

-- copiar o carrinho de visitante (sessão) no login
INSERT INTO cart_items (user_id, product_id)
SELECT $1, unnest($2::uuid[])
ON CONFLICT DO NOTHING;
```

**8. Afiliado: validar o link no checkout e painel**

```sql
-- validar o código do cookie (ativo e não é o próprio comprador)
SELECT user_id FROM affiliates
 WHERE code = $1 AND status = 'active' AND user_id <> $2;

-- liberar comissões após 7 dias (rodar ao abrir o painel ou em tarefa agendada)
UPDATE affiliate_commissions SET status = 'available'
 WHERE status = 'pending' AND available_at <= now();

-- painel do afiliado
SELECT status, COUNT(*) AS vendas, COALESCE(SUM(amount_cents), 0) AS total_cents
  FROM affiliate_commissions
 WHERE affiliate_id = $1
 GROUP BY status;

-- reembolso: cancela a comissão ainda não paga
UPDATE affiliate_commissions SET status = 'cancelled'
 WHERE order_id = $1 AND status IN ('pending', 'available');
```

**9. Cadastro e perfis**

```sql
-- cadastro na loja: usuário base + perfil de cliente, na mesma transação
BEGIN;
INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id;
INSERT INTO customers (user_id, accepts_marketing) VALUES ($4, $5);
COMMIT;

-- virar afiliado com a mesma conta
INSERT INTO affiliates (user_id, code) VALUES ($1, $2);

-- login: só contas ativas; quais perfis a pessoa tem
SELECT u.id, u.name, u.password_hash,
       (c.user_id IS NOT NULL) AS is_customer,
       (a.user_id IS NOT NULL) AS is_affiliate,
       (e.user_id IS NOT NULL AND e.status = 'active') AS is_employee
  FROM users u
  LEFT JOIN customers  c ON c.user_id = u.id
  LEFT JOIN affiliates a ON a.user_id = u.id
  LEFT JOIN employees  e ON e.user_id = u.id
 WHERE lower(u.email) = lower($1) AND u.status = 'active';
```

**10. Permissões de um funcionário** (usada pelo `requirePermission`)

```sql
SELECT e.user_id, e.job_title, e.status AS employee_status, u.status, u.name, u.email,
       COALESCE(array_agg(DISTINCT r.name) FILTER (WHERE r.name IS NOT NULL), '{}') AS roles,
       COALESCE(array_agg(DISTINCT p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
  FROM employees e
  JOIN users u ON u.id = e.user_id
  LEFT JOIN employee_roles er   ON er.employee_id = e.user_id
  LEFT JOIN roles r             ON r.id = er.role_id
  LEFT JOIN role_permissions rp ON rp.role_id = r.id
  LEFT JOIN permissions p       ON p.id = rp.permission_id
 WHERE e.user_id = $1
 GROUP BY e.user_id, u.id;
-- 0 linhas: não é funcionário, a rota devolve 403
```

## Decisões de modelagem e evals atendidos

Cada decisão abaixo responde a uma falha comum de sistemas de pagamento, catalogada nos evals do projeto (`evals/payment_evals.json`).

| Decisão | Por quê | Evals |
| --- | --- | --- |
| Dinheiro em `INTEGER` (centavos), inclusive comissões | Sem erro de arredondamento; conversão para reais só no adapter | PAG-01, PAG-23, PAG-32, PAG-40 |
| Carrinho sem preço; `order_items.unit_price_cents` copiado no checkout | Preço sempre do banco no momento da compra; mudança de preço não afeta pedidos antigos | PAG-02, PAG-41 |
| PK `(user_id, product_id)` no carrinho e `(order_id, product_id)` nos itens | O mesmo e-book não entra duas vezes | PAG-42 |
| `orders` separado de `payments` | Pix expirou ou foi recusado? Nova tentativa, até em outro gateway, sem novo pedido | PAG-24 |
| Índice único parcial: 1 pagamento pendente por pedido | O banco barra o clique duplo mesmo se o código falhar | PAG-03 |
| `merchant_reference` único, formato `estante-<uuid>` | Identificador por tentativa, sem colisão na credencial compartilhada da Pagsmile | PAG-04, PAG-36 |
| `UNIQUE (gateway, gateway_payment_id)` | Ids iguais em gateways diferentes não conflitam | PAG-14 |
| `CHECK` nos status + `UPDATE ... WHERE status = 'pending'` | Status inválido não entra; corrida entre webhook e polling resolvida pelo banco | PAG-05, PAG-06 |
| `CHECK` ligando `paid`/`approved` às datas | Pedido pago sempre tem `paid_at`; pagamento aprovado sempre tem `approved_at` | PAG-05 |
| `payment_events.event_key` único | Webhook reenviado não duplica nada; histórico completo do pagamento | PAG-11 |
| `amount_cents` e `currency` no pagamento, conferidos na aprovação | Pagamento com valor divergente não libera o produto | PAG-35 |
| Comissão criada na mesma transação que marca o pedido como pago | Nunca existe comissão de pedido não pago | PAG-38 |
| `affiliate_commissions.order_id` único | Uma comissão por pedido, mesmo com webhook repetido | PAG-11, PAG-38 |
| Afiliado validado no checkout e `a.user_id <> o.user_id` na comissão | Ninguém ganha comissão comprando pelo próprio link | PAG-37 |
| Taxa copiada para a comissão (`commission_bps`) | Mudar a taxa do afiliado não altera vendas passadas | PAG-40 |
| `available_at` = pagamento + 7 dias; reembolso cancela | Comissão não é liberada antes do prazo de arrependimento | PAG-39 |
| `expires_at TIMESTAMPTZ` calculado pela aplicação | Não depende do relógio UTC do gateway | PAG-24, PAG-31, PAG-33 |
| `gateway_response` sanitizada; sem coluna de CPF | Auditoria sem guardar dados pessoais | PAG-30 |
| `file_key` em pasta privada | Download só pela rota que confere pedido pago | PAG-20 |
| Sessão no servidor com cookie httpOnly | Logout imediato, token fora do alcance de JavaScript | PAG-43, PAG-44 |
| `lower(email)` único | "Lucas@x.com" e "lucas@x.com" não viram duas contas | — |
| UUID como chave | URLs não revelam quantos pedidos existem nem permitem adivinhar ids | PAG-19 |
| Sem `ON DELETE CASCADE` | Registro financeiro não some junto com usuário ou produto | — |

**Decisões sobre usuários e permissões**

| Decisão | Por quê | Evals |
| --- | --- | --- |
| `users` como base + uma tabela por perfil (herança tabela por tipo) | Campos próprios por perfil, chaves estrangeiras precisas, vários perfis por pessoa | — |
| Carrinho e pedidos apontam para `customers`; comissões para `affiliates`; papéis para `employees` | O banco impede, por exemplo, papel para quem não é funcionário | PAG-45 |
| `CHECK (affiliate_id <> user_id)` em `orders` | Autoindicação barrada também pelo banco | PAG-37 |
| Papéis com permissões (RBAC) e código que verifica a permissão, não o nome do papel | Mudar o que um papel faz não exige alterar código | PAG-46 |
| Funcionário `inactive` ou usuário `blocked` perdem acesso na hora | Permissões lidas do banco a cada requisição interna | PAG-46 |
| `granted_by` e `paid_by` | Auditoria: quem deu cada papel e quem marcou cada comissão como paga | — |

**Por que o CPF não é guardado:** a Pagsmile exige CPF na criação do Pix, então ele é validado no checkout e enviado ao gateway, mas não fica no banco. Menos dado pessoal guardado significa menos risco e menos obrigação pela LGPD.

## Migrations, seed e testes do banco

O banco sobe do zero com um comando, sempre igual em qualquer máquina: o Docker Compose cria o Postgres, as migrations criam as tabelas e o seed coloca os dados de exemplo.

**Ferramenta de migration:** `node-pg-migrate` (SQL puro, combina com o driver `pg`) ou Knex. Escolha uma e use sempre ela; nunca altere o banco à mão.

```
db/
├─ migrations/
│  └─ 001_initial.sql      # o script desta página
├─ seeds/
│  └─ 001_products.sql     # catálogo de exemplo + usuário de teste
└─ test-setup.js           # cria banco de teste e limpa tabelas entre testes
```

```json
// package.json
"scripts": {
  "db:migrate": "node-pg-migrate up",
  "db:rollback": "node-pg-migrate down",
  "db:seed": "node scripts/seed.js",
  "db:reset": "npm run db:rollback -- 0 && npm run db:migrate && npm run db:seed"
}
```

**Seed sugerido**

- 12 e-books fictícios, de R$ 3,50 a R$ 14,00 (mesma faixa do catálogo da empresa), nos formatos `ebook`, `guia` e `apostila`, com capas geradas por você.
- 1 produto `active = false`, para testar que ele some do catálogo e do carrinho.
- Papéis `admin`, `suporte`, `financeiro` e `catalogo`, as 7 permissões e a matriz da seção de usuários.
- Usuários de teste (senhas no README, hash gerado no seed, nunca escrito no SQL):
  - `cliente@estante.dev` — só cliente
  - `afiliado@estante.dev` — cliente e afiliado (código `parceiro-teste`, 10%)
  - `admin@estante.dev` — funcionário com papel `admin`
  - `suporte@estante.dev` — funcionário com papel `suporte` (para testar o 403 em reembolso)
- Arquivos PDF de exemplo em `storage/private/`, pasta fora de `public/` e listada no `.gitignore` se forem grandes.

**Docker Compose do banco**

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: app
      POSTGRES_DB: estante
    ports: ["5432:5432"]
    volumes: ["pgdata:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d estante"]
      interval: 5s
      retries: 10
volumes:
  pgdata:
```

**Testes do banco (TDD)** — escritos antes da migration, rodando contra um banco de teste real, não mock:

- [ ] `price_cents = 0` é recusado pelo `CHECK`
- [ ] Status fora da lista é recusado em `orders`, `payments` e `affiliate_commissions`
- [ ] Segundo pagamento `pending` no mesmo pedido falha com erro 23505 (PAG-03)
- [ ] Dois `merchant_reference` iguais falham (PAG-04)
- [ ] Mesmo `event_key` duas vezes gera só uma linha com `ON CONFLICT DO NOTHING` (PAG-11)
- [ ] Duas aprovações concorrentes deixam um único evento, um único pedido pago e uma única comissão (PAG-06)
- [ ] Aprovação com valor diferente não altera nada (PAG-35)
- [ ] Checkout soma os preços atuais dos produtos, não valores antigos (PAG-41)
- [ ] O mesmo e-book não entra duas vezes no carrinho nem no pedido (PAG-42)
- [ ] E-book já comprado não entra no carrinho (PAG-42)
- [ ] Carrinho vazio não cria pedido
- [ ] Pedido com afiliado gera comissão de 10% arredondada para baixo só ao ser pago (R$ 9,99 gera 99 centavos) (PAG-38, PAG-40)
- [ ] Compra pelo próprio link de afiliado não gera comissão (PAG-37)
- [ ] Reembolso cancela a comissão `pending` ou `available` (PAG-39)
- [ ] Código de afiliado com maiúsculas ou espaço é recusado
- [ ] `Lucas@x.com` e `lucas@x.com` não podem coexistir
- [ ] Pedido `paid` sem `paid_at` é recusado
- [ ] `updated_at` muda sozinho depois de um `UPDATE`

Usuários e permissões:

- [ ] Cadastro cria `users` e `customers` juntos; se um falhar, nenhum fica gravado
- [ ] Papel para quem não tem linha em `employees` falha pela chave estrangeira (PAG-45)
- [ ] Pedido com `affiliate_id` igual ao `user_id` é recusado pelo `CHECK` (PAG-37)
- [ ] Funcionário com papel `suporte` recebe 403 ao reembolsar; com `financeiro`, consegue (PAG-46)
- [ ] Funcionário `inactive` ou usuário `blocked` recebe 403 mesmo tendo o papel (PAG-46)
- [ ] Cliente comum recebe 403 em qualquer rota `/admin` (PAG-45)
- [ ] Permissões de quem tem dois papéis são a união dos dois

## Login e sessão

Nenhum requisito obriga um tipo específico de login. A vaga pede "implementar melhorias nos sistemas de autenticação e autorização" e "noções de autenticação, autorização e segurança web"; o desafio lista "autenticação de usuário" só como diferencial. A escolha recomendada é **sessão no servidor com cookie httpOnly** (`express-session` + `connect-pg-simple`), porque é o que o site da empresa aparenta usar.

| O que se observou no site da empresa (29/11/2026) | O que indica |
| --- | --- |
| Login em `/entrar` é um formulário HTML comum (`POST`, campos `email` e `password`), sem JavaScript | Autenticação no servidor, não token guardado no navegador |
| Nenhum cookie visível para o JavaScript da página | Cookie de sessão `httpOnly` (ou nenhum antes do login) |
| Páginas de conta com `cache-control: private, no-store` | Conteúdo por usuário, sem cache compartilhado |
| A mesma tela diz "acompanhe suas compras e acesse seus links de afiliado"; `/entrar?afiliados=1` usa o mesmo formulário | Uma conta só para cliente e afiliado |

Por que sessão e não JWT neste projeto:

- As páginas são EJS renderizadas no servidor; o navegador manda o cookie sozinho em cada página, sem código extra.
- Logout e bloqueio de conta funcionam na hora: basta apagar a linha em `session`. Um JWT continua válido até expirar.
- O token fica fora do alcance de JavaScript (`httpOnly`), o que reduz o estrago de um XSS.
- A sessão também guarda o carrinho de visitante e o token CSRF.

Configuração mínima:

```js
app.use(session({
  store: new (connectPgSimple(session))({ pool, createTableIfMissing: true }),
  name: 'estante.sid',
  secret: env.SESSION_SECRET,          // longo e aleatório, só no .env
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: env.NODE_ENV === 'production', maxAge: 7 * 24 * 3600 * 1000 },
}));

// no login, depois de conferir a senha com bcrypt.compare:
req.session.regenerate(err => { /* ... */ req.session.userId = user.id; /* copia carrinho de visitante */ });
```

Regras: `regenerate()` no login evita fixação de sessão; mensagem única "e-mail ou senha inválidos" não revela quais e-mails existem; rate limit na rota de login; `req.session.destroy()` no logout. O usuário vira afiliado criando uma linha em `affiliates` a partir da própria conta, sem novo login.

## Questões em aberto

- [x] **Carrinho com vários itens:** incluído (`cart_items` e `order_items`).
- [x] **Afiliados:** incluído (`affiliates` e `affiliate_commissions`, comissão padrão de 10%).
- [x] **Sessão:** `express-session` + `connect-pg-simple`, cookie httpOnly.
- [ ] **Taxa de comissão:** 10% é uma suposição; o site da empresa mostra repasse de 80% para criadores de conteúdo, mas não a taxa de afiliados. Pergunte na entrevista.
- [ ] **Repasse do afiliado:** o modelo só marca a comissão como `paid`; transferência real fica fora do escopo.
- [ ] **Ferramenta de migration:** `node-pg-migrate` ou Knex.
- [ ] **Prazo:** carrinho e afiliados aumentam o trabalho. Se o tempo apertar, entregue primeiro o fluxo com carrinho e deixe o painel do afiliado por último; as tabelas já ficam prontas.

* [x] **Hierarquia de usuários:** `users` como base; perfis `customers`, `affiliates` e `employees`; papéis e permissões só para funcionários.
* [ ] **Painel interno:** no prazo do desafio, basta uma tela `/admin/pedidos` com reembolso protegido por `orders:refund`, para demonstrar o controle de acesso. As outras permissões podem ficar só no seed e nos testes.

Rotas, fluxo de pagamento e plano de execução: [arquitetura.md](arquitetura.md) e [plano de execução](../../CLAUDE.md#plano-de-execução).
