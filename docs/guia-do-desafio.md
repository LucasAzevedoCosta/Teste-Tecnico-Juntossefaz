# Guia do Desafio Técnico — Juntos Se Faz (Full Stack Júnior Node.js)

Criado em 27/11/2026 · Atualizado em 30/11/2026 · Autor: Lucas

## Resumo e estratégia

Recomendação: construa uma **mini-livraria digital com pagamento Pix** em Node.js + Express + EJS + PostgreSQL + Docker, integrada aos **dois gateways (Juntos Se Faz e Pagsmile)**, com o cliente escolhendo no checkout. É o projeto mais parecido com o produto real da empresa e usa exatamente a stack da vaga.

O que a pesquisa revelou:

- A Juntos Se Faz é uma **livraria digital** (e-books, livros, guias, apostilas) com 2.391 publicações, pagamento via Pix, área do cliente, assinatura e programa de afiliados.
- A empresa tem **um gateway de pagamentos próprio em staging** (juntosefaz.com.br/gateway) e ele é uma das duas opções obrigatórias do desafio. Usá-lo mostra que você estudou a casa.
- O gateway deles é **simulado e não guarda nada**: não persiste dados, não consulta o estado anterior e não envia webhooks. Então o seu banco de dados precisa ser a fonte da verdade do status do pagamento. Esse é o ponto técnico mais importante do desafio.
- Funcionalidade (25%) e integração com o gateway (25%) valem metade da nota. Qualidade de código vale 20%. O README diz claramente que um app simples e funcional vale mais que um complexo e incompleto.

Arquitetura: um **adapter por gateway** atrás de um contrato comum (padrão Strategy). O checkout mostra as duas opções; um gateway sem credenciais aparece desabilitado com aviso, em vez de quebrar a aplicação. Isso marca "integração com ambos os gateways", SOLID e design patterns de uma vez. Cuidado: as credenciais de sandbox da Pagsmile são o maior risco de prazo, então faça o Juntos Se Faz funcionar primeiro.

Prazo: 3 dias úteis a partir do envio do e-mail. Confira a data exata do e-mail; se ele chegou hoje, 27/11 (sexta), o prazo vai até quarta, 02/12.

## A empresa: Juntos Se Faz

A Juntos Se Faz opera uma livraria online brasileira de produtos digitais, com pagamento via Pix ([catálogo](https://www.juntosefaz.com.br/catalogo)). A vaga descreve a plataforma como um sistema de venda de produtos digitais com pagamentos, gestão de usuários, afiliados e painel administrativo.

| Aspecto | O que existe hoje |
| --- | --- |
| Produto | Livraria: E-book, Livro, Guia, Apostila, Outro material |
| Tamanho do catálogo | 2.391 publicações em 200 páginas |
| Preços típicos | R$ 3,50 a R$ 14,00 (guias e autoajuda de R$ 3,50 a R$ 9,90) |
| Exemplos de títulos | Formação em Vendas Digitais (R$ 3,50), A Força da Fé (R$ 5,90), fábulas de Esopo infantis (R$ 8 a R$ 14) |
| Categorias | Gêneros (Romance, Negócios, Psicologia, Tecnologia, Espiritualidade Católica...) e categorias amplas (Literatura Brasileira, Religião, Idiomas...) |
| Pagamento | Pix |
| Área do cliente | Login (Entrar), Meus pedidos, Meus livros, favoritos |
| Outras áreas | Assinatura "Baixe Livros" (30 dias a 1 ano), programa de afiliados, candidaturas, tickets de suporte, loja física |
| Gateway próprio | API REST de pagamentos em staging ([gateway](https://www.juntosefaz.com.br/gateway)) |

Como o site funciona (use como referência de UX):

- Cabeçalho com logo, busca "Buscar na loja", "Meus pedidos", "Entrar" e contador do carrinho.
- Barra lateral de filtros (formato, gênero, categoria) e ordenação: Mais recentes, Mais vendidos, Menor/Maior preço, Título A–Z.
- Grade de produtos com capa, título, autor, preço e botão "Adicionar".
- Paginação por query string (`?pagina=2`), IDs de produto em UUID, capas em WebP servidas de outro domínio (baixelivros.com.br).
- Visual claro e minimalista (tema branco), com barra inferior no celular.

LinkedIn: não consegui ler a página (o LinkedIn bloqueia leitura automática). Se puder, cole aqui o texto da aba "Sobre" para completar esta seção.

## Quem trabalha lá e o que a presença pública mostra

Não encontrei nenhum desenvolvedor ou funcionário identificável, nem posts técnicos sobre a infraestrutura. A empresa quase não tem pegada pública fora do próprio site, então o que dá para saber da tecnologia vem de inspecionar o site e o gateway (próxima seção).

| Fonte | O que mostra (consultado em 27/11/2026) |
| --- | --- |
| LinkedIn, aba Pessoas | "Nenhum funcionário listado"; 0 usuários associados |
| LinkedIn, aba Sobre | 2 a 10 funcionários; 253 seguidores; setor cadastrado como "Comércio varejista de artigos do vestuário e acessórios"; slogan "Conhecimento que transforma." |
| LinkedIn, publicações | Dois posts de 1 dia atrás: 10 vagas de Analista de Suporte e 10 de Telemarketing, R$ 2.500 + VR R$ 980, comentários desabilitados |
| [GitHub juntossefaz](https://github.com/juntossefaz) | Organização criada em 25/11/2026, só o repositório do teste, nenhum membro público |
| Site, /candidaturas | Vagas de Dev Júnior, Pleno, Sênior, Ciência de Dados, Telemarketing, Suporte e Consultor de Vendas (R$ 12/hora + 10% de comissão) |
| Site, rodapé | Sem CNPJ, endereço ou razão social visíveis |
| Site, página inicial | Só a rota / mostra "Site em manutenção" (HTTP 503); o resto do site funciona normalmente (/catalogo, /pdf/:id, /candidaturas, /gateway) |
| Loja física (/loja) | "0 produtos" |
| Produtos | Muitos itens marcados "Livro · Baixe Livros", com capas do domínio baixelivros.com.br |

**Pontos de atenção.** Nada disso prova problema, e empresas novas costumam ter pouca presença. Mas a combinação (empresa de 2 a 10 pessoas abrindo dezenas de vagas CLT ao mesmo tempo, setor errado no LinkedIn, GitHub de dois dias, sem CNPJ no site) pede cuidado:

- [ ] Pergunte o CNPJ e a razão social na entrevista e confira na Receita Federal
- [ ] Use uma senha nova e exclusiva ao criar a conta no gateway deles
- [ ] Use só dados fictícios no sandbox (a própria documentação pede isso)
- [ ] Nunca pague taxa de inscrição, curso, equipamento ou "material"
- [ ] Envie documentos pessoais (RG, CPF, conta bancária) só depois de uma proposta formal com o CNPJ
- [ ] Mantenha o projeto no seu GitHub, com licença sua: ele é portfólio seu de qualquer jeito

Vale fazer o desafio: o projeto serve para o seu portfólio em qualquer processo seletivo.

## O desafio

Você deve entregar uma aplicação full stack com pagamento integrado a pelo menos um de dois gateways (Juntos Se Faz ou Pagsmile), rodando só em sandbox/staging, sem dinheiro real ([repositório do teste](https://github.com/juntossefaz/testevagajunior)). Tema, identidade visual, stack e regras de negócio são livres.

**Requisitos mínimos**

| Camada | Obrigatório |
| --- | --- |
| Front-end | Interface funcional e responsiva; formulário que inicia a transação; exibição do status do pagamento; tratamento de erros e feedback visual |
| Back-end | API própria; integração com o gateway; criar e consultar pagamentos; persistência em banco; validação de entrada; tratamento de erros e exceções; credenciais guardadas com segurança |

**Diferenciais** (contam a favor): autenticação de usuário, histórico de transações, integração com os dois gateways, webhooks, testes automatizados, Docker e Docker Compose, deploy, boas práticas de segurança, documentação da API.

**Critérios de avaliação**

| Critério | Peso | Como garantir a nota |
| --- | --- | --- |
| Funcionalidade da aplicação | 25% | Fluxo completo sem erro: catálogo, checkout, Pix, status |
| Integração com o gateway | 25% | Criar, consultar, aprovar/cancelar, tratar erros 401/422/429 |
| Organização e qualidade do código | 20% | Camadas claras, nomes bons, commits pequenos |
| Segurança e validação | 10% | Validação no back, `.env`, senha com hash, helmet, rate limit |
| Criatividade e UX | 10% | Tela de Pix com código copia-e-cola, status ao vivo |
| Documentação | 10% | README completo + Swagger |

**Regras de entrega**

- Não faça fork. Crie um repositório novo e independente na sua conta do GitHub, acessível aos avaliadores.
- Nunca suba credenciais. Inclua um `.env.example`.
- Envie os links respondendo o e-mail recebido, em até 3 dias úteis.

**Uso de IA** é permitido e não penaliza, mas o README precisa dizer: quais ferramentas usou, em quais etapas, quais partes do código tiveram ajuda, com que objetivo, e como você revisou e testou o código gerado. Você precisa entender e explicar cada linha na entrevista técnica.

## Gateway Juntos Se Faz (recomendado)

O gateway é uma API REST JSON com token Bearer, só em staging: as operações são simuladas, nada é gravado e nenhum dinheiro é movido ([documentação](https://www.juntosefaz.com.br/gateway/docs)).

**Primeiro passo:** crie a conta em [gateway/conta](https://www.juntosefaz.com.br/gateway/conta?tab=cadastro), ative o acesso e pegue o token de staging. A documentação não explica onde o token aparece; procure no painel da conta.

| Item | Valor |
| --- | --- |
| Base URL | `https://www.juntosefaz.com.br/gateway/api/v1` |
| Autenticação | `Authorization: Bearer SEU_TOKEN` + `Content-Type: application/json` |
| Rate limit | 120 requisições/minuto por IP |
| Tamanho máximo do corpo | 32 KB |
| Recursos | payments, pix, charges, customers, orders, subscriptions, invoices, refunds, transfers, payouts, cards, payment-links, webhooks, disputes, transactions, recipients, plans, coupons, products, checkout-sessions |
| Utilitários | `GET /health` (status ok) e `GET /balance` (saldo simulado) |

**Operações de cada recurso** (mesmo padrão para todos):

| Método e rota | Resultado |
| --- | --- |
| `POST /payments` | 201, cria com `status: pending` (ou o status enviado) |
| `GET /payments` | 200, lista demo, filtro opcional `?reference=` |
| `GET /payments/:id` | 200, apenas ecoa o ID |
| `PUT` / `PATCH /payments/:id` | 200, `status: updated` (não persiste) |
| `DELETE /payments/:id` | 200, `status: deleted` |
| `POST /payments/:id/approve` | `approved` |
| `POST /payments/:id/decline` | `declined` |
| `POST /payments/:id/cancel` | `cancelled` |
| `POST /payments/:id/capture` | `captured` |
| `POST /payments/:id/refund` | `refunded` |
| `POST /payments/:id/expire` | `expired` |
| `POST /payments/:id/retry` | `pending` |
| `POST /payments/:id/confirm` | `confirmed` |

Campos aceitos na criação: `amount`, `currency`, `description`, `name`, `email`, `reference`, `customer_id`, `payment_id`, `order_id`, `method`, `quantity`, `interval`, `url`, `reason`, `metadata`, `status`. Nenhum é obrigatório; só `amount` é validado (número finito positivo). Campos desconhecidos são ignorados.

```json
POST /payments
{
  "amount": 39.9,
  "currency": "BRL",
  "reference": "pedido-123",
  "method": "pix",
  "email": "cliente@exemplo.com",
  "metadata": { "order_id": "..." }
}

201 Created
{
  "id": "payments_0123456789abcdef",
  "type": "payments",
  "status": "pending",
  "environment": "staging",
  "simulated": true,
  "created_at": "2026-01-01T12:00:00.000Z",
  "pix_code": "SIMULATED_PIX_NOT_PAYABLE_payments_0123456789abcdef"
}
```

**Erros que seu código deve tratar**

| HTTP | Corpo | Significado |
| --- | --- | --- |
| 400 | `request_error` | JSON inválido |
| 401 | `invalid_token` | Token ausente ou inválido |
| 404 | `endpoint_not_found` | Rota desconhecida |
| 413 | `request_error` | Corpo acima de 32 KB |
| 422 | `invalid_amount` | Valor inválido |
| 429 | varia | Rate limit excedido |
| 500 | `request_error` | Erro interno |
| 503 | `sandbox_unavailable` | Token do servidor não configurado |

**O que isso significa para o seu código** (a parte que mais vai te diferenciar):

- O gateway não guarda estado. `GET /payments/:id` só devolve o ID, não o status real. Então **o seu PostgreSQL é a fonte da verdade**: grave o `gateway_payment_id` e o status a cada resposta.
- Não há webhooks de saída. Para "pagar" no staging, chame `POST /payments/:id/approve` a partir de um botão "Simular pagamento" (visível só em ambiente de teste) ou de um endpoint interno que imite um webhook.
- As ações não validam o estado anterior. Valide você mesmo as transições (ex.: não aprovar pedido cancelado). Isso é regra de negócio e conta pontos.
- O `pix_code` não é pagável e não vem QR. Gere o QR Code você mesmo a partir do `pix_code` (pacote `qrcode` no npm) e mostre um botão "Copiar código Pix".
- Explique tudo isso no README. Mostra que você leu a documentação deles com atenção.

## Como o gateway Juntos Se Faz foi construído

Tudo indica um app **Node.js + Express renderizado no servidor, hospedado na Vercel**, o mesmo app servindo a livraria e o gateway. Inspecionei os cabeçalhos HTTP, o HTML e o JavaScript público em 27/11/2026; são deduções a partir de evidências, não informação oficial.

| Evidência observada | O que indica |
| --- | --- |
| `server: Vercel` e `x-vercel-id: gru1::iad1::...` | Hospedagem na Vercel: entrada pela borda de São Paulo (gru1), função rodando no leste dos EUA (iad1), modelo serverless |
| `x-dns-prefetch-control: off`, `x-download-options: noopen`, `origin-agent-cluster: ?1`, `x-xss-protection: 0`, `x-permitted-cross-domain-policies: none` | Conjunto exato de cabeçalhos padrão do middleware **helmet** do Express |
| CSP com `script-src 'self'`, `script-src-attr 'none'`, `img-src` liberando só `baixelivros.com.br/media/` | Política de segurança estrita: nenhum JavaScript inline é executado |
| `ETag: W/"19-..."` | ETag fraco gerado automaticamente pelo Express |
| `ratelimit: "120-in-1min"; r=119; t=60` e `ratelimit-policy` com `pk=` | **express-rate-limit** (versão recente, cabeçalhos padrão IETF), 120 req/min por IP |
| JSON malformado devolve 400 mesmo sem token; rota inexistente sem token devolve 401 (não 404) | Ordem dos middlewares: parser de JSON → rate limit → autenticação → rotas → 404 |
| Erro 413 acima de 32 KB | `express.json({ limit: '32kb' })` |
| `cache-control: no-store` nas respostas da API | Respostas de pagamento nunca ficam em cache |
| Páginas do gateway com zero `<script>` e CSS com `?v=7` | HTML gerado no servidor (template como EJS) e cache busting manual de assets |
| Página 404 do gateway usa o layout e os assets da livraria | Um único app Express atende loja e gateway |
| 20 recursos × 14 operações = 280, + `/health` e `/balance` = 282 | Os "282 endpoints" saem de um roteador genérico gerado em laço, não de 282 rotas escritas à mão |
| IDs no formato `<recurso>_<16 hex>` e GET que só ecoa o ID | Gateway sem estado e sem banco: mock determinístico para candidatos |
| Cadastro com nome (mín. 3), perfil, empresa opcional, e-mail, senha (mín. 10) e confirmação | Token de staging só depois da ativação da conta |

**O que o JavaScript público da livraria (`/assets/site.js`) revela**

- Melhoria progressiva: "Adicionar ao carrinho" é um `<form method="post" action="/carrinho/:id">` que funciona sem JS. Com JS, o mesmo formulário vai por `fetch` com `Accept: application/json`, e a mesma rota responde JSON (negociação de conteúdo, `res.format()` no Express).
- Dinheiro em centavos: `Math.round(Number(price) * 100)`. O repasse ao criador de conteúdo é calculado como 80% do preço.
- Botão "Copiar código Pix" com `navigator.clipboard` e plano B (abre o campo e seleciona o texto se a cópia falhar). O mesmo botão copia o link de afiliado.
- Acessibilidade: `aria-label`, `aria-pressed`, respeito a `prefers-reduced-motion`, link "Pular para o conteúdo".
- Existe um painel de criador com áreas pedidos, produtos e novo produto: criadores vendem na plataforma.

**Como um roteador genérico como o deles pode ser escrito** (bom para explicar na entrevista):

```js
const RESOURCES = ['payments', 'pix', 'charges', 'customers' /* ... 20 */];
const ACTIONS = { approve: 'approved', decline: 'declined', cancel: 'cancelled',
  capture: 'captured', refund: 'refunded', expire: 'expired', retry: 'pending', confirm: 'confirmed' };

for (const resource of RESOURCES) {
  const r = express.Router();
  r.post('/', (req, res) => res.status(201).json(simulate(resource, req.body)));
  r.get('/:id', (req, res) => res.json(echo(resource, req.params.id)));
  for (const [action, status] of Object.entries(ACTIONS)) {
    r.post(`/:id/${action}`, (req, res) => res.json(echo(resource, req.params.id, status)));
  }
  api.use(`/${resource}`, r);
}
```

**Copie no seu projeto** (mostra que você estudou o código deles): `helmet` com CSP estrita e todo JS em `/public`, `express-rate-limit` com `standardHeaders`, `express.json({ limit: '32kb' })`, `Cache-Control: no-store` nas rotas de pagamento, valores em centavos, formulários que funcionam sem JS, botão de copiar Pix com plano B.

**Perguntas boas para fazer a eles na entrevista**

- A vaga cita AWS (EC2, S3, RDS), mas o site roda na Vercel. Como a infraestrutura está dividida?
- A vaga cita PostgreSQL e Firebase. O que fica em cada um?
- O gateway vai virar um produto real ou é só o ambiente de avaliação de candidatos?
- Como funciona hoje o repasse de 80% para criadores e afiliados?

## Gateway Pagsmile (segunda opção no checkout)

A Pagsmile é um gateway real, com sandbox de verdade, QR Code Pix pronto e webhook assinado. Ela complementa bem o Juntos Se Faz: um é um mock sem estado, o outro tem comportamento real. Credenciais: a Pagsmile não tem cadastro aberto (o painel de merchant é liberado pelo time comercial), então use no desenvolvimento o app\_id e a security key públicos de sandbox que a própria documentação publica nos exemplos. Se quiser credenciais próprias, peça pelo [site da Pagsmile](https://www.pagsmile.com/) no dia 1.

| Item | Valor |
| --- | --- |
| Sandbox | `https://gateway-test.pagsmile.com/` |
| Produção | `https://gateway.pagsmile.com/` |
| Criar Pix | `POST /trade/pay` com `method: "PIX"` |
| Autenticação | `Authorization: Basic Base64(app_id:security_key)` |
| Campos obrigatórios | `app_id`, `method`, `out_trade_no` (seu ID do pedido), `notify_url`, `timestamp` (`yyyy-MM-dd HH:mm:ss`), `subject`, `order_amount` (string), `order_currency: BRL`, `buyer_id`, `customer.name`, `customer.identify.type` (CPF/CNPJ), `customer.identify.number` |
| Limites | Mínimo R$ 0,10, máximo R$ 50.000 por transação |
| Resposta | `trade_no`, `trade_status: PROCESSING`, `qr_code` (copia-e-cola), `qr_code_url`, `qr_code_img` (PNG base64), `pay_url` |
| Erro comum | 400 `duplicate-out_trade_no` (pedido repetido) |

**Consultar um pagamento:** `POST https://gateway-test.pagsmile.com/trade/query` com `app_id`, `timestamp` e `out_trade_no` ou `trade_no`. A resposta traz `trade_status` (ex.: `SUCCESS`), valor, dados do pagador do Pix e `refuse_detail` quando recusado ([Payin Detail](https://docs.pagsmile.com/reference/payin/payin-detail.md)).

**Dados de teste do sandbox:** CPF `11032341882`, nome "Test User Name", telefone `5511987654321`. A página de dados de teste não ensina a simular um Pix pago ([dados de teste](https://docs.pagsmile.com/reference/payin/data/data-for-test-sandbox.md)); se não houver forma de aprovar no painel, use a consulta periódica e registre no README que o sandbox fica em `PROCESSING`.

**Teste real no sandbox (29/11/2026, credencial pública):** `POST /trade/pay` devolveu `code 10000`, `trade_status: PROCESSING`, `qr_code`, `qr_code_url`, `qr_code_img`, `pay_url` e `expired: "7200"` (o Pix vale 2 horas). `POST /trade/query` devolveu o mesmo pagamento em `PROCESSING`, com `order_amount` como número (1.00) e `create_time` 3 horas à frente do horário enviado (relógio do servidor em UTC). O checkout de testes não tem botão para simular pagamento, então o pagamento fica em `PROCESSING`. Nunca pague o QR do sandbox com o app do seu banco.

**Mapeamento de status para o seu banco** (o adapter traduz, o resto do sistema só conhece os seus status):

| Seu status | Juntos Se Faz | Pagsmile |
| --- | --- | --- |
| `pending` | `pending` | `PROCESSING` |
| `approved` | `approved`, `confirmed`, `captured` | `SUCCESS` |
| `declined` | `declined`, `failed` | recusa com `refuse_detail` |
| `cancelled` | `cancelled` | `CANCEL` |
| `expired` | `expired` | (expiração do Pix) |
| `refunded` | `refunded` | `REFUNDED` |

Fonte: [Pix Payin](https://docs.pagsmile.com/reference/payin/submit-a-payin/brazil/pix.md) e [ambientes](https://docs.pagsmile.com/reference/payin/environments.md).

**Webhook (IPN)** — a Pagsmile faz POST no seu `notify_url` com `trade_no`, `out_trade_no`, `trade_status` (SUCCESS, CANCEL, REFUNDED...), `amount`, `method`, `currency`, `timestamp` ([notificação](https://docs.pagsmile.com/reference/payin/notification.md)):

1. Responda rápido com HTTP 200 e `success` (ou `{"result":"success"}`), antes da lógica de negócio.
2. Sem resposta, ela reenvia em 10, 30, 60, 120, 360 e 840 minutos. Seu handler precisa ser idempotente.
3. Assinatura no header `Pagsmile-Signature: t=<timestamp>,v2=<assinatura>`: calcule HMAC-SHA256 do corpo **bruto** com a SecretKey e compare com `v2`. Rejeite timestamps antigos.
4. Em Express, use `express.raw({ type: 'application/json' })` só nessa rota, para ter o corpo bruto.

Mesmo sem credenciais da Pagsmile, implementar a verificação HMAC em uma rota de webhook (com teste unitário) mostra segurança e conhecimento de webhooks, que são diferenciais da vaga.

## Ideia de projeto: "Estante Pix", uma mini-livraria digital

Uma loja de e-books e guias baratos (R$ 3,50 a R$ 14), com checkout Pix e download liberado depois do pagamento aprovado. Espelha o negócio real da empresa em escala de teste júnior. O nome é só sugestão; não use a marca nem o logo da Juntos Se Faz.

**Escopo essencial (faça primeiro, precisa funcionar 100%)**

- [ ] Catálogo com 10 a 15 e-books de seed: capa, título, autor, formato, preço
- [ ] Busca por título e filtro por formato/categoria
- [ ] Cadastro e login (sessão ou JWT em cookie httpOnly, senha com bcrypt)
- [ ] Checkout de um item: formulário com nome, e-mail e CPF validados
- [ ] Escolha do gateway no checkout (Juntos Se Faz ou Pagsmile), criação do Pix e gravação no PostgreSQL
- [ ] Tela do Pix: QR Code + botão "Copiar código" + status atualizando a cada 3 s
- [ ] Botão "Simular pagamento aprovado/recusado" (só em staging)
- [ ] Pedido aprovado libera o e-book em "Meus livros"
- [ ] "Meus pedidos" com histórico e status de cada transação
- [ ] Mensagens de erro claras e página de erro amigável

**Extras (só depois do essencial)**

- [ ] Docker Compose com app + Postgres
- [ ] Testes com Jest + Supertest (validação, serviço de pagamento com gateway mockado, webhook)
- [ ] Swagger em `/api-docs`
- [ ] Webhook da Pagsmile com HMAC e idempotência
- [ ] Cancelamento e reembolso pelo painel
- [ ] Painel admin simples: lista de pedidos e totais
- [ ] Link de afiliado (`?ref=codigo`) gravado no pedido, só se sobrar tempo: conversa direto com o programa de afiliados deles
- [ ] GitHub Actions rodando lint + testes
- [ ] Deploy (Render, Railway ou uma EC2 na AWS)

Não faça carrinho com vários itens, assinatura ou cartão de crédito. Um item por pedido deixa o fluxo simples e sem bugs.

## Stack e arquitetura

**A versão atual da arquitetura está no documento separado** [arquitetura/arquitetura.md](arquitetura/arquitetura.md) ([PDF](arquitetura/arquitetura.pdf)), com camadas, módulos, middlewares, fluxo de pagamento, Docker, CI e testes. Esta seção mostra a primeira versão.

Use exatamente a stack da vaga: quem avalia vê na hora que você já trabalha do jeito deles.

| Camada | Escolha | Por quê |
| --- | --- | --- |
| Runtime | Node.js 20 LTS + Express | Requisito da vaga |
| Linguagem | JavaScript (ou TypeScript, se já domina) | TypeScript é diferencial, mas não arrisque o prazo |
| Views | EJS + CSS próprio responsivo | A vaga pede HTML5, CSS3 e EJS |
| Banco | PostgreSQL 16 com `pg` (SQL puro) ou Knex com migrations | Mostra SQL e modelagem; migrations impressionam |
| HTTP para o gateway | `axios` com `timeout` e interceptor de erro | Simples e testável |
| Validação | `zod` ou `express-validator` + validação de CPF (`cpf-cnpj-validator`) | Segurança e validação valem 10% |
| Auth | `bcrypt` + `express-session` (ou JWT em cookie httpOnly) | Diferencial |
| Segurança | `helmet`, `express-rate-limit`, `csrf-csrf` ou token CSRF próprio | Boas práticas |
| QR Code | `qrcode` | Gera o QR a partir do `pix_code` |
| Testes | Jest + Supertest | Diferencial |
| Docs da API | `swagger-ui-express` | Diferencial |
| Infra | Docker + Docker Compose; GitHub Actions | Requisito e diferencial |

**Estrutura de pastas em camadas** (rota → controller → service → repository / gateway):

```
estante-pix/
├─ src/
│  ├─ app.js                 # monta o Express, middlewares, rotas
│  ├─ server.js              # sobe o servidor
│  ├─ config/env.js          # lê e valida o .env (falha se faltar token)
│  ├─ routes/                # web.routes.js (EJS) e api.routes.js (JSON)
│  ├─ controllers/           # recebem req/res, chamam services
│  ├─ services/              # regras de negócio (OrderService, PaymentService)
│  ├─ repositories/          # SQL: users, products, orders, payments
│  ├─ gateways/
│  │  ├─ PaymentGateway.js   # contrato: createPayment, getPayment, approve, cancel
│  │  ├─ JuntosSeFazGateway.js
│  │  ├─ PagsmileGateway.js  # opcional
│  │  └─ index.js            # escolhe pelo env PAYMENT_GATEWAY
│  ├─ middlewares/           # auth, errorHandler, validate, rateLimit
│  ├─ validators/            # schemas zod
│  ├─ errors/                # AppError, GatewayError
│  └─ views/                 # EJS: layouts, partials, páginas
├─ public/                   # css, js (polling do status), imagens
├─ db/migrations/ e db/seeds/
├─ tests/                    # unit e integration
├─ openapi/openapi.yaml
├─ Dockerfile
├─ docker-compose.yml
├─ .env.example
└─ README.md
```

O ponto-chave é a pasta `gateways/`: o `PaymentService` só conhece o contrato `PaymentGateway`, nunca o axios ou a URL. Os dois adapters ficam registrados juntos e o pedido escolhe qual usar. É o "D" do SOLID (inversão de dependência) e o padrão Strategy, ótimos para falar na entrevista.

```js
// gateways/PaymentGateway.js — o contrato que os dois adapters cumprem
// createPayment({ amountCents, orderId, customer }) -> { gatewayPaymentId, status, pixCode, qrCodeImg? }
// getPayment(gatewayPaymentId)                     -> { status }
// simulate(gatewayPaymentId, outcome)               -> { status }   (só Juntos Se Faz)
// verifyWebhook(rawBody, headers)                   -> boolean     (só Pagsmile)

// gateways/index.js — registro dos gateways
const registry = {
  juntossefaz: new JuntosSeFazGateway(env.jsf),
  pagsmile: new PagsmileGateway(env.pagsmile),
};

function getGateway(name) {
  const gateway = registry[name];
  if (!gateway) throw new AppError(400, 'Gateway inválido');
  if (!gateway.isConfigured()) throw new AppError(503, `${gateway.label} indisponível no momento`);
  return gateway;
}

const availableGateways = () =>
  Object.entries(registry).map(([id, g]) => ({ id, label: g.label, enabled: g.isConfigured() }));
```

No checkout, mostre dois cartões de rádio ("Pix via Juntos Se Faz" e "Pix via Pagsmile") vindos de `availableGateways()`. Um gateway sem credenciais aparece desabilitado com a frase "indisponível no momento". O valor enviado no formulário é validado contra a lista no servidor (zod `enum`). Cada adapter traduz o status do gateway para os seus status (tabela na seção da Pagsmile).

**`.env.example`**

```
NODE_ENV=development
PORT=3000
DATABASE_URL=postgres://app:app@db:5432/estante
SESSION_SECRET=troque-isto
DEFAULT_GATEWAY=juntossefaz
ENABLED_GATEWAYS=juntossefaz,pagsmile
JSF_API_URL=https://www.juntosefaz.com.br/gateway/api/v1
JSF_API_TOKEN=
PAGSMILE_API_URL=https://gateway-test.pagsmile.com
PAGSMILE_APP_ID=
PAGSMILE_SECURITY_KEY=
PAGSMILE_WEBHOOK_SECRET=
WEBHOOK_SECRET=
```

## Modelagem do banco (PostgreSQL)

**A versão atual do modelo está no documento separado** [arquitetura/modelagem-banco.md](arquitetura/modelagem-banco.md) ([PDF](arquitetura/modelagem-banco.pdf)), com carrinho, afiliados, hierarquia de usuários (cliente, afiliado, funcionário com papéis), sessão de login, dicionário de dados, estados, consultas e testes. Esta seção mostra a primeira versão (um e-book por pedido).

Cinco tabelas: `users`, `products`, `orders`, `payments` e `payment_events`. A regra central: **um pedido pode ter várias tentativas de pagamento**, cada uma em um gateway, mas só uma pendente por vez. Dinheiro sempre em centavos inteiros, e o banco garante as regras com `CHECK`, `UNIQUE` e um índice parcial, não só o código.

```mermaid
erDiagram
    users ||--o{ orders : "faz"
    products ||--o{ orders : "vendido em"
    orders ||--o{ payments : "tentativas"
    payments ||--o{ payment_events : "histórico"
```

Usuários e produtos geram pedidos; cada pedido tem uma ou mais tentativas em `payments`, e cada mudança de status vira uma linha em `payment_events`.

```sql
-- PostgreSQL 16 (gen_random_uuid() é nativo desde o 13)

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(160) NOT NULL,
  password_hash TEXT NOT NULL,
  role          VARCHAR(20) NOT NULL DEFAULT 'customer'
                CHECK (role IN ('customer', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE products (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       VARCHAR(200) NOT NULL,
  author      VARCHAR(120),
  format      VARCHAR(20) NOT NULL CHECK (format IN ('ebook', 'livro', 'guia', 'apostila')),
  category    VARCHAR(60),
  description TEXT,
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  cover_url   TEXT,
  file_key    TEXT NOT NULL,            -- caminho do arquivo em pasta privada (nunca em /public)
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX products_active_title ON products (active, title);

CREATE TABLE orders (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id),
  product_id   UUID NOT NULL REFERENCES products(id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),   -- preço congelado na compra
  currency     CHAR(3) NOT NULL DEFAULT 'BRL',
  status       VARCHAR(20) NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'paid', 'cancelled', 'refunded')),
  paid_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX orders_user_created ON orders (user_id, created_at DESC);

CREATE TABLE payments (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           UUID NOT NULL REFERENCES orders(id),
  gateway            VARCHAR(20) NOT NULL CHECK (gateway IN ('juntossefaz', 'pagsmile')),
  merchant_reference VARCHAR(64) NOT NULL UNIQUE,  -- 'estante-<uuid>': reference (JSF) / out_trade_no (Pagsmile)
  gateway_payment_id VARCHAR(100),                 -- id do JSF ou trade_no da Pagsmile
  method             VARCHAR(20) NOT NULL DEFAULT 'pix',
  status             VARCHAR(20) NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'approved', 'declined', 'cancelled', 'expired', 'refunded')),
  amount_cents       INTEGER NOT NULL CHECK (amount_cents > 0),
  currency           CHAR(3) NOT NULL DEFAULT 'BRL',
  pix_code           TEXT,                         -- copia e cola; o QR é gerado na hora a partir dele
  pix_qr_url         TEXT,                         -- só Pagsmile
  expires_at         TIMESTAMPTZ,                  -- calculado pela aplicação (Pagsmile: agora + expired)
  approved_at        TIMESTAMPTZ,
  gateway_response   JSONB,                        -- já sanitizada: sem CPF, e-mail ou dados bancários
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (gateway, gateway_payment_id)
);
-- no máximo UM pagamento pendente por pedido (bloqueia clique duplo)
CREATE UNIQUE INDEX payments_one_pending_per_order ON payments (order_id) WHERE status = 'pending';
CREATE INDEX payments_order ON payments (order_id);

CREATE TABLE payment_events (
  id             BIGSERIAL PRIMARY KEY,
  payment_id     UUID NOT NULL REFERENCES payments(id),
  event_key      VARCHAR(150) NOT NULL UNIQUE,     -- ex.: 'pagsmile:<trade_no>:SUCCESS'
  source         VARCHAR(20) NOT NULL CHECK (source IN ('api', 'webhook', 'polling', 'simulation')),
  gateway_status VARCHAR(30),                      -- status bruto do gateway (PROCESSING, approved...)
  from_status    VARCHAR(20),
  to_status      VARCHAR(20) NOT NULL,
  amount_cents   INTEGER,                          -- valor informado pelo gateway no evento
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX payment_events_payment ON payment_events (payment_id, created_at);
```

Se usar `express-session` com `connect-pg-simple`, a biblioteca cria a tabela `session` sozinha; ela não entra no modelo de negócio.

**As três consultas mais importantes**

```sql
-- 1. Aprovar só se ainda estiver pendente (resolve corrida entre webhook e polling)
BEGIN;
UPDATE payments
   SET status = 'approved', approved_at = now(), updated_at = now()
 WHERE id = $1 AND status = 'pending' AND amount_cents = $2 AND currency = 'BRL'
RETURNING order_id;                                -- 0 linhas = já processado ou valor divergente
INSERT INTO payment_events (payment_id, event_key, source, gateway_status, from_status, to_status, amount_cents)
VALUES ($1, $3, $4, $5, 'pending', 'approved', $2)
ON CONFLICT (event_key) DO NOTHING;               -- webhook reenviado não duplica
UPDATE orders SET status = 'paid', paid_at = now(), updated_at = now()
 WHERE id = $6 AND status = 'pending';
COMMIT;

-- 2. Marcar Pix vencidos (rodar no polling ou ao abrir a tela)
UPDATE payments SET status = 'expired', updated_at = now()
 WHERE status = 'pending' AND expires_at < now();

-- 3. "Meus livros"
SELECT p.* FROM orders o JOIN products p ON p.id = o.product_id
 WHERE o.user_id = $1 AND o.status = 'paid'
 ORDER BY o.paid_at DESC;
```

**Decisões de modelagem e os evals que cada uma atende** (para explicar na entrevista):

| Decisão | Por quê | Evals |
| --- | --- | --- |
| Dinheiro em `INTEGER` (centavos) | Sem erro de arredondamento; conversão só no adapter | PAG-01, PAG-23, PAG-32 |
| `orders.amount_cents` congelado na compra | Preço do banco, nunca do formulário; mudança de preço não afeta pedido antigo | PAG-02 |
| `orders` separado de `payments` | Pix expirou? Nova tentativa, até em outro gateway, sem novo pedido | PAG-24 |
| Índice único parcial: 1 pagamento pendente por pedido | O banco barra o clique duplo mesmo se o código falhar | PAG-03 |
| `merchant_reference` único no formato `estante-<uuid>` | Identificador por tentativa, sem colisão na credencial compartilhada | PAG-04, PAG-36 |
| `UNIQUE (gateway, gateway_payment_id)` | O mesmo id de dois gateways diferentes não conflita | PAG-14 |
| `CHECK` nos status + `UPDATE ... WHERE status = 'pending'` | Status inválido não entra; corrida resolvida pelo banco | PAG-05, PAG-06 |
| `payment_events.event_key` único | Webhook reenviado não duplica nada; histórico completo do pagamento | PAG-11 |
| `amount_cents` e `currency` no pagamento, conferidos na aprovação | Pagamento com valor divergente não libera o produto | PAG-35 |
| `expires_at TIMESTAMPTZ` calculado pela aplicação | Sem depender do relógio UTC do gateway | PAG-24, PAG-31, PAG-33 |
| `gateway_response` sanitizada | Auditoria sem guardar dados pessoais | PAG-30 |
| `file_key` em pasta privada | Download só pela rota que confere pedido pago | PAG-20 |
| `lower(email)` único | Lucas@x.com e lucas@x.com não viram duas contas | — |

Status do pedido x status do pagamento: o pedido só fica `paid` quando um pagamento é aprovado. Pagamento `expired`, `declined` ou `cancelled` deixa o pedido `pending`, e o cliente pode gerar um novo Pix.

## Rotas e fluxo de pagamento

O pedido nasce `pending`, o Pix é criado no gateway, e só uma aprovação (simulada ou via webhook) muda o pedido para `paid` e libera o e-book.

```mermaid
flowchart LR
    A[Cliente escolhe e-book] --> B[API cria pedido<br/>preço vem do banco]
    B --> C[Gateway cria Pix<br/>pending salvo no banco]
    C --> D[Tela do Pix<br/>QR + polling a cada 3 s]
    D --> E[Simulação ou webhook]
    E --> F{Aprovado?}
    F -- sim --> G[Pedido pago<br/>e-book liberado]
    F -- não --> H[Pedido recusado<br/>cliente gera novo Pix]
```

Cada mudança de status passa pela validação de transição no seu back-end, porque o gateway em staging não verifica o estado anterior.

**API JSON** (documente no Swagger)

| Método | Rota | Auth | O que faz |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | não | Cria usuário (bcrypt) |
| POST | `/api/auth/login` | não | Abre sessão |
| GET | `/api/products` | não | Lista com `?q=`, `?format=`, `?page=` |
| POST | `/api/orders` | sim | Cria pedido + Pix no gateway escolhido (body `gateway: juntossefaz \| pagsmile`) |
| GET | `/api/orders` | sim | Histórico do usuário |
| GET | `/api/payments/:id` | sim (dono) | Status atual do banco; para Pagsmile pendente, consulta /trade/query antes de responder (usado no polling) |
| POST | `/api/payments/:id/simulate` | sim, só em staging | Só para pagamentos Juntos Se Faz: body `{"outcome":"approve"\|"decline"}` chama a ação no gateway |
| POST | `/api/payments/:id/cancel` | sim (dono) | Cancela se ainda `pending` |
| POST | `/api/webhooks/pagsmile` | assinatura HMAC | IPN da Pagsmile: verifica `Pagsmile-Signature`, responde `success`, processa de forma idempotente |
| GET | `/api/health` | não | Checa app, banco e `GET /health` do gateway |

**Páginas EJS**: `/` (catálogo), `/produto/:id`, `/login`, `/cadastro`, `/checkout/:productId`, `/pagamento/:id` (QR + status), `/meus-pedidos`, `/meus-livros`.

**O coração do código** (exemplo do serviço, para você entender e reescrever do seu jeito):

```js
// services/PaymentService.js
const TRANSITIONS = {
  pending:  ['approved', 'declined', 'cancelled', 'expired'],
  approved: ['refunded'],
};

class PaymentService {
  constructor({ gateway, paymentsRepo, ordersRepo }) {
    this.gateway = gateway;           // JuntosSeFazGateway ou PagsmileGateway
    this.paymentsRepo = paymentsRepo;
    this.ordersRepo = ordersRepo;
  }

  async createPix(order, customer) {
    const result = await this.gateway.createPayment({
      amount: order.amount_cents / 100,
      reference: order.id,
      email: customer.email,
    });
    return this.paymentsRepo.create({
      orderId: order.id,
      gateway: this.gateway.name,
      gatewayPaymentId: result.id,
      status: result.status,           // 'pending'
      amountCents: order.amount_cents,
      pixCode: result.pixCode,
    });
  }

  async changeStatus(payment, nextStatus, source) {
    const allowed = TRANSITIONS[payment.status] || [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(409, `Transição inválida: ${payment.status} -> ${nextStatus}`);
    }
    // numa transação SQL: atualiza payment, grava payment_event, atualiza order
  }
}
```

No `JuntosSeFazGateway`, crie uma instância do axios com `baseURL`, header `Authorization: Bearer ${token}` e `timeout: 10000`, e converta os erros do gateway (401, 422, 429, 503) em `GatewayError` com mensagens amigáveis para o usuário.

## Segurança e validação

A regra de ouro: o servidor nunca confia no navegador. O preço vem do banco, o status vem do gateway ou do webhook verificado, e o token do gateway nunca sai do back-end.

- [ ] Preço calculado no servidor a partir do `product_id`; ignore qualquer `amount` enviado pelo formulário
- [ ] Token do gateway só no `.env`; `config/env.js` falha na inicialização se ele faltar; `.env` no `.gitignore`
- [ ] Validação com zod em todo body e query: e-mail, CPF válido (dígitos verificadores), UUIDs, tamanho máximo
- [ ] Senhas com bcrypt (custo 10 a 12); nunca logar senha, token ou CPF completo
- [ ] Sessão em cookie `httpOnly`, `sameSite=lax`, `secure` em produção
- [ ] Autorização por dono: usuário só vê os próprios pedidos e pagamentos (evita IDOR)
- [ ] Download do e-book só se o pedido estiver `paid`, servido por rota protegida (nunca pasta pública)
- [ ] `helmet`, rate limit no login e na criação de pedidos, proteção CSRF nos formulários EJS
- [ ] SQL sempre parametrizado (`$1, $2`), nunca concatenado
- [ ] EJS com `<%= %>` (escapa HTML) em vez de `<%- %>` para dados do usuário (evita XSS)
- [ ] Webhook: corpo bruto + HMAC-SHA256 com `crypto.timingSafeEqual` + janela de tempo + idempotência
- [ ] Rota de simulação desabilitada quando `NODE_ENV=production`
- [ ] Middleware de erro central: resposta genérica ao usuário, detalhe só no log
- [ ] `npm audit` sem vulnerabilidades altas antes de entregar

## Plano de execução em 3 dias

No fim do dia 2 o fluxo essencial precisa estar funcionando de ponta a ponta; o dia 3 é para extras, testes e README. Faça commits pequenos com mensagens claras (`feat: cria pagamento pix`, `fix: valida cpf`) desde o primeiro minuto. Em cada item com código, siga o TDD: commit dos testes falhando primeiro, depois a implementação.

**Dia 1 — Base e integração**

- [ ] Criar conta no gateway Juntos Se Faz (token de staging) e solicitar conta de sandbox na Pagsmile
- [ ] Testar o gateway no Postman/Insomnia: `GET /health`, `POST /payments`, `POST /payments/:id/approve`
- [ ] Criar o repositório novo (sem fork), `.gitignore`, `.env.example`, ESLint + Prettier
- [ ] `docker-compose.yml` com Postgres; migrations e seed de 10 a 15 e-books
- [ ] Configurar Jest + Supertest e escrever as baterias 1 a 4 (validação, status, dois adapters) antes do código; depois Express + EJS: layout, catálogo com busca e filtro
- [ ] `JuntosSeFazGateway` + `PaymentService.createPix` funcionando via rota de API, já atrás do contrato PaymentGateway e do registro de gateways

**Dia 2 — Fluxo completo**

- [ ] Testes de rotas e autenticação (baterias 6 e 7) primeiro; depois cadastro e login com bcrypt e sessão
- [ ] Checkout com validação (zod + CPF) e erros exibidos no formulário
- [ ] Página do Pix: QR Code, botão copiar, polling do status, botões de simulação
- [ ] PagsmileGateway (Pix + /trade/query), seletor de gateway no checkout e regras de transição de status + `payment_events`
- [ ] Meus pedidos e Meus livros (download protegido)
- [ ] Tratamento central de erros, helmet, rate limit, CSRF
- [ ] Teste manual do fluxo inteiro, inclusive token errado e valor inválido

**Dia 3 — Qualidade e entrega**

- [ ] Bateria 5 (webhook) antes da implementação; revisar cobertura (\`jest --coverage\`) e conferir no Git que cada \`feat:\` tem um \`test:\` antes
- [ ] Webhook da Pagsmile com HMAC e idempotência + testes dos dois adapters com respostas mockadas
- [ ] Swagger em `/api-docs`
- [ ] Dockerfile da aplicação; `docker compose up` sobe tudo do zero
- [ ] GitHub Actions com lint + testes
- [ ] Deploy, se der tempo (Render ou Railway são os mais rápidos)
- [ ] README completo com prints/GIF do fluxo
- [ ] Clonar o repositório numa pasta limpa e seguir o próprio README para garantir que funciona
- [ ] Responder o e-mail com os links

## Uso de IA: como usar, registrar e explicar

Usar IA é permitido e não tira pontos. O que conta é documentar com honestidade e conseguir explicar cada linha na entrevista ([regras do teste](https://github.com/juntossefaz/testevagajunior)). Trate a IA como um colega mais experiente que revisa e sugere, não como quem escreve o projeto por você.

**O que o README precisa responder** (os 5 itens exigidos):

1. Quais ferramentas de IA você usou
2. Em quais etapas do desenvolvimento
3. Quais funcionalidades ou trechos de código tiveram ajuda
4. Com qual objetivo
5. Como o código gerado foi revisado, validado e testado

**Onde usar e onde evitar**

| Etapa | Usar IA? | Como usar | Como validar |
| --- | --- | --- | --- |
| Pesquisa da empresa e das APIs | Sim | Resumir documentação, comparar os dois gateways | Conferir cada campo e URL na documentação oficial |
| Planejamento e arquitetura | Sim, para discutir | Pedir críticas à sua proposta de camadas e banco | Você decide; anote o porquê de cada decisão |
| Modelagem do banco | Com cuidado | Revisar seu SQL, sugerir índices e constraints | Rodar as migrations e testar consultas reais |
| Adapters dos gateways | Pouco | Tirar dúvidas pontuais (Basic Auth, HMAC) | Chamar o sandbox de verdade e comparar com a doc |
| Regras de negócio (status, preço) | Evitar | Escreva você; é o que mais perguntam na entrevista | Testes unitários das transições |
| Segurança | Para revisar | Pedir uma revisão do código procurando falhas | Checklist da seção de segurança + `npm audit` |
| CSS e layout EJS | Sim | Gerar base responsiva e ajustar à mão | Testar no celular e no desktop |
| Testes automatizados | Sim | Sugerir casos de borda a partir dos requisitos, antes da implementação (TDD) | Ver todos falharem antes do código existir e passarem depois |
| README e Swagger | Sim | Revisar clareza e português | Seguir o README numa pasta limpa |
| Debug | Sim | Explicar mensagens de erro | Entender a causa antes de aplicar a correção |

**Metodologia: TDD (desenvolvimento guiado por testes)**

O projeto segue TDD: primeiro escrevemos toda a bateria de testes de uma funcionalidade, a partir dos requisitos e da documentação dos gateways; só depois implementamos o código que faz esses testes passarem. Os testes viram a especificação do comportamento e a principal forma de validar tudo que a IA sugeriu.

1. **Requisitos → casos de teste:** listamos os comportamentos esperados (ex.: "não aprova pedido cancelado", "rejeita CPF inválido", "webhook com assinatura errada devolve 401"). A IA ajuda a sugerir casos de borda; a lista final é revisada por você.
2. **Vermelho:** escrevemos os testes (Jest + Supertest, gateways mockados) e confirmamos que todos falham. Commit: `test: casos de transição de status do pagamento`.
3. **Verde:** implementamos o mínimo de código para os testes passarem. Commit: `feat: transições de status do pagamento`.
4. **Refatoração:** melhoramos nomes e estrutura com os testes sempre verdes. Commit: `refactor: ...`.
5. **Repetir** para a próxima funcionalidade.

Ordem das baterias de teste:

| Ordem | Bateria de testes | Tipo | Exemplos de casos |
| --- | --- | --- | --- |
| 1 | Validação (zod, CPF, e-mail) | Unitário | CPF com dígito errado, e-mail inválido, campos faltando |
| 2 | Regras de status do pagamento | Unitário | pending → approved permitido; cancelled → approved bloqueado (409) |
| 3 | Adapter Juntos Se Faz | Unitário com HTTP mockado | Mapeia 201/pending; trata 401, 422, 429, 503 |
| 4 | Adapter Pagsmile | Unitário com HTTP mockado | Monta Basic Auth; mapeia PROCESSING e SUCCESS; trata `duplicate-out_trade_no` |
| 5 | Webhook Pagsmile | Unitário + integração | HMAC válido aceito; inválido ou timestamp antigo recusado; evento repetido ignorado |
| 6 | Rotas da API | Integração (Supertest) | Criar pedido com cada gateway, preço vindo do banco, usuário não vê pedido de outro |
| 7 | Autenticação | Integração | Cadastro, login, senha errada, rota protegida sem sessão |

O histórico do Git é a prova do TDD: os avaliadores podem ver cada commit `test:` vindo antes do `feat:` correspondente. Por isso, só declare TDD no README se seguir esse fluxo de verdade, e não junte teste e implementação no mesmo commit.

**Evals: avaliação do código sugerido pela IA**

Além do TDD, o projeto usa evals: 46 cenários fixos com as falhas mais comuns em sistemas de pagamento (dinheiro em float, preço vindo do cliente, cobrança duplicada, webhook sem assinatura, IDOR, simulação exposta em produção...). Seis deles (PAG-31 a PAG-36) vieram do teste real no sandbox da Pagsmile: expiração do Pix, tipo do valor, fuso UTC, sandbox que não aprova, aprovar sem conferir valor e identificador previsível. Antes de aceitar código de IA, rode os evals da categoria: entregue o cenário à IA, compare com o resultado esperado e registre PASSOU ou FALHOU. Eval crítico com falha bloqueia o merge. Cada eval aponta para o teste automatizado que prova o comportamento.

- [ ] Colocar `evals/payment_evals.json` no repositório e atualizar o campo `resultados` a cada rodada
- [ ] Colocar o PDF de registro de IA e evals em `docs/`
- [ ] Ao achar um erro novo da IA, criar um eval novo (PAG-47 em diante) e o teste correspondente
- [ ] Citar no README a taxa de acerto por ferramenta (ex.: 42 de 46 evals passaram na primeira sugestão)

Erros comuns de IA neste projeto: inventar campos da API da Pagsmile ou do gateway Juntos Se Faz, usar `JSON.parse` antes de verificar a assinatura do webhook, comparar assinaturas com `===` em vez de `crypto.timingSafeEqual`, usar `float` para dinheiro e confiar no preço enviado pelo formulário. Confira sempre esses pontos.

**Como registrar enquanto desenvolve** (bem mais fácil do que lembrar tudo no fim):

- [ ] Crie `docs/USO_DE_IA.md` no dia 1 e anote cada uso relevante na hora: data, ferramenta, o que pediu, o que aproveitou, o que mudou
- [ ] Nos commits com ajuda de IA, acrescente uma linha no corpo da mensagem, ex.: `IA: ChatGPT sugeriu a estrutura do teste; casos de borda escritos por mim`
- [ ] Marque arquivos ou funções com ajuda forte com um comentário curto no topo, ex.: `// Base gerada com IA e revisada: ver docs/USO_DE_IA.md`
- [ ] Guarde 2 ou 3 prompts que deram certo para mostrar na entrevista
- [ ] Registre também quando a IA errou e como você percebeu: isso mostra senso crítico

Lembre de declarar também o uso de IA na pesquisa e no planejamento. Este guia foi feito com o Claude (pesquisa sobre a empresa, análise das APIs e da infraestrutura do gateway, proposta de arquitetura), então isso entra no README.

**Exemplos de prompts úteis**

- "Aqui está meu PaymentService. Que casos de borda eu não tratei? Não reescreva o código, só liste."
- "Explique linha a linha como esta verificação HMAC funciona e por que ela usa o corpo bruto."
- "Revise esta rota procurando falhas de segurança: IDOR, validação, XSS, SQL injection."
- "Sugira casos de teste para esta tabela de transições de status."
- "Este erro aparece ao subir o docker compose: \[erro\]. Qual a causa provável?"

**Modelo para a seção do README** (adapte ao que você realmente fez):

```markdown
## Uso de IA

### Ferramentas
- Claude: pesquisa sobre a empresa e os gateways, planejamento da arquitetura
- ChatGPT / GitHub Copilot: [como usou de fato]

### Etapas e trechos assistidos
| Etapa | Trecho | Objetivo | Quanto foi da IA |
|---|---|---|---|
| Planejamento | Estrutura de pastas e modelagem inicial | Discutir alternativas | Sugestão revisada e alterada por mim |
| Front-end | CSS base responsivo (`public/css`) | Ganhar tempo no layout | Base gerada, ajustada manualmente |
| Testes (TDD) | Bateria de testes escrita antes de cada funcionalidade | Encontrar casos de borda | Casos sugeridos, testes escritos e revisados por mim |
| Documentação | Revisão do README | Clareza do texto | Revisão de texto |

### O que escrevi sem IA
- Regras de transição de status e cálculo de preço
- Adapters dos gateways, a partir da documentação oficial

### Como validei
- Conferi campos, URLs e autenticação na documentação oficial de cada gateway
- Testei o fluxo completo nos dois sandboxes
- TDD: toda a bateria de testes de cada funcionalidade foi escrita antes da implementação (commits `test:` antes dos `feat:`)
- O código sugerido pela IA só entrou quando fez os testes já existentes passarem
- Testes automatizados (`npm test`): validação, transições de status, dois adapters, webhook, rotas e autenticação
- Revisão manual de segurança com o checklist do projeto

### Erros da IA que corrigi
- [ex.: sugeriu comparar a assinatura com `===`; troquei por `crypto.timingSafeEqual`]
```

**Perguntas prováveis sobre IA na entrevista**

- Mostre um trecho que a IA gerou e explique o que ele faz.
- Teve algo que a IA sugeriu e você não aceitou? Por quê?
- Como você garantiu que os campos da API estavam certos?
- Se a IA sumisse amanhã, você conseguiria manter este código?

Regra prática: se você não consegue explicar um trecho sem olhar, reescreva até conseguir antes de entregar.

## README, entrega e entrevista

O README vale 10% sozinho e é a primeira coisa que o avaliador abre. Siga esta ordem, que cobre tudo o que o desafio exige:

1. Nome e descrição do projeto (1 parágrafo + print ou GIF)
2. Objetivo
3. Tecnologias usadas
4. Como rodar localmente (`git clone`, `cp .env.example .env`, `docker compose up`, URL de acesso, usuário de teste do seed)
5. Variáveis de ambiente (tabela: nome, descrição, exemplo)
6. Gateways integrados, como o usuário escolhe e diferenças entre eles (mock sem estado x sandbox real)
7. Como a integração funciona: diagrama do fluxo, o fato de o staging não persistir estado, como você resolveu (banco como fonte da verdade, simulação via `/approve`)
8. Funcionalidades principais
9. Decisões técnicas e trade-offs (camadas, Strategy, centavos, transições de status)
10. Testes: como rodar e o que cobrem
11. Documentação da API (link do Swagger)
12. Uso de IA: ferramentas, etapas, trechos assistidos, objetivo, como revisou e testou
13. Link da aplicação hospedada (se houver)
14. Próximos passos que você faria com mais tempo

**Checklist final antes de enviar**

- [ ] Repositório público (ou com acesso dado aos avaliadores), sem fork
- [ ] Nenhum token no histórico do Git (`git log -p | grep -i token`)
- [ ] `.env.example` presente e completo
- [ ] Projeto sobe do zero seguindo só o README
- [ ] Links enviados em resposta ao e-mail, dentro do prazo

**Modelo de resposta ao e-mail**

> Olá, equipe de Recrutamento e Seleção!
>
> Segue minha solução para o teste técnico de Desenvolvedor Full Stack Júnior:
>
> - Repositório: \<link do GitHub>
> - Aplicação hospedada: \<link, se houver>
> - Documentação da API: \<link do Swagger>
>
> Construí uma livraria digital com checkout Pix integrada ao Gateway Juntos Se Faz em staging. Os detalhes de arquitetura, execução e uso de IA estão no README.
>
> Obrigado pela oportunidade. Fico à disposição.
>
> Lucas

**Perguntas prováveis na entrevista técnica** (treine respostas em voz alta)

- Por que o banco é a fonte da verdade do status, e não o gateway?
- Como você garante que o cliente não altera o preço no navegador?
- O que acontece se o gateway receber o mesmo webhook duas vezes?
- Como funciona a verificação HMAC e por que usar o corpo bruto?
- Por que separar `orders` e `payments`?
- Como você trocaria de gateway sem mexer no `PaymentService`?
- Como você guarda senhas e credenciais?
- O que você testou e o que ficou sem teste?
- Onde você usou IA e como validou o que ela gerou?
- Como colocaria isso na AWS (EC2 para a app, RDS para o Postgres, S3 para capas e e-books)?

Comportamental: prepare uma história curta de um bug difícil que você resolveu, uma de algo que aprendeu sozinho e por que quer trabalhar numa plataforma de produtos digitais.
