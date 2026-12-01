# Casos de teste — Estante Pix

Este documento tem duas partes:

1. **Casos de teste manuais:** roteiro para executar no navegador (REQ-27 e prints do README).
2. **Inventário dos testes automatizados:** os testes do Jest, gerados a partir da execução real (`jest --json`).

Rastreio: cada caso cita a issue (REQ-xx) e os evals (PAG-xx / ARQ-xx) que comprova. 📸 marca bons momentos para print do README.

---

## Parte 1 — Casos de teste manuais

### Preparação

1. `.env` com `SESSION_SECRET`, `PAYMENT_SIMULATION_ENABLED=true`, `JSF_API_TOKEN` e as credenciais de sandbox da Pagsmile.
2. `make up` e abrir **http://localhost:3000**. Para começar limpo: `make reset`.
3. Contas do seed (senha `estante-teste-123`): `cliente@estante.dev`, `afiliado@estante.dev` (código `parceiro-teste`), `admin@estante.dev`, `suporte@estante.dev`.
4. Use uma **janela anônima** quando o caso pedir outro usuário (as sessões ficam separadas).
5. Para os casos que mexem no banco, abra um terminal SQL:
   `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec db psql -U app -d estante`
6. Ids dos e-books do seed: `5e1b0000-0000-4000-8000-0000000000NN` (01 = Pix sem Mistério, R$ 7,90; 03 = Receitas Rápidas, R$ 9,90; 12 = inativo).

Marque cada caso como **OK** ou **FALHOU** e anote o que viu.

### Catálogo (REQ-09)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-01 📸 | Catálogo e paginação | Abrir `/` | 8 cards com capa, título, autor, preço e "Adicionar ao carrinho"; "11 resultados"; botão "Próxima" leva à página 2 com 3 cards; o "Manual do Fax" (inativo) não aparece | REQ-09 |
| CT-02 | Busca e filtro | Buscar `pix`; depois limpar e escolher formato "Apostila" | 1 resultado (Pix sem Mistério); depois 3 apostilas. Buscar `' OR 1=1 --` mostra "Nenhum e-book encontrado", sem erro | REQ-09, PAG-26 |
| CT-03 | Página do produto | Clicar num título; depois abrir `/produto/abc` e `/produto/5e1b0000-0000-4000-8000-000000000012` | Detalhes, preço e botão; as duas URLs seguintes mostram "Página não encontrada" (404) | REQ-09 |
| CT-04 | Responsivo | DevTools → modo celular (375 px) em `/`, `/carrinho`, página do Pix | Nada estoura a largura; cards em uma coluna; menu quebra linha | REQ-09 |

### Cadastro, login e sessão (REQ-10)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-05 | Cadastro | "Criar conta" com nome, e-mail novo e senha de 8+ caracteres | Entra na conta: aparecem "Meus pedidos", "Meus livros", "Afiliados", "Sair" e o aviso "Olá, …!" | REQ-10 |
| CT-06 | E-mail repetido | Cadastrar de novo com o mesmo e-mail em MAIÚSCULAS | "Este e-mail já tem cadastro. Entre na sua conta." (409); nada é criado | REQ-10 |
| CT-07 | Validação no servidor | Cadastro com e-mail `abc`, senha `123` e confirmação diferente | Mensagens por campo: "E-mail inválido.", "pelo menos 8 caracteres", "As senhas não conferem." | ARQ-21 |
| CT-08 | Mensagem única no login | Entrar com senha errada; depois com e-mail inexistente | As duas vezes: "E-mail ou senha inválidos." (mesma mensagem) | PAG-44 |
| CT-09 | Limite de tentativas | Com um e-mail que ainda não foi usado em login nesse minuto, errar a senha 6 vezes seguidas | A 6ª mostra "Muitas tentativas de login…" (429) | PAG-44 |
| CT-10 | Sair | Logado, clicar "Sair"; depois abrir `/meus-pedidos` | Volta ao catálogo deslogado; `/meus-pedidos` manda para `/entrar` | PAG-43 |
| CT-11 | Cookie seguro | DevTools → Application → Cookies → `estante.sid` | `HttpOnly` marcado e `SameSite=Lax` (o `Secure` só em produção) | PAG-43 |

### Carrinho (REQ-11)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-12 | Adicionar com JavaScript | No catálogo, clicar "Adicionar ao carrinho" | A página não recarrega; contador do cabeçalho sobe; aparece "Adicionado ao carrinho." | REQ-11 |
| CT-13 | Adicionar sem JavaScript | DevTools → desativar JavaScript; clicar "Adicionar" | Vai para `/carrinho` com o item e o aviso (o formulário funciona sem JS) | REQ-11, ARQ-22 |
| CT-14 | Sem duplicar e remover | Adicionar o mesmo e-book 2 vezes; depois "Remover" | Só 1 unidade; total certo; remover tira o item | PAG-42 |
| CT-15 | Carrinho de visitante vai para a conta | Deslogado, adicionar 2 e-books; depois entrar na conta | O carrinho da conta tem os 2 e-books | REQ-10 |
| CT-16 | Preço sempre atual | Com um item no carrinho, no SQL: `UPDATE products SET price_cents = 1500 WHERE title = 'Pix sem Mistério';` e recarregar `/carrinho` (voltar para 790 depois) | Total mostra R$ 15,00 (preço do banco, não o de quando entrou) | PAG-41 |
| CT-17 | Produto desativado | No SQL: `UPDATE products SET active = false WHERE title = 'Receitas Rápidas para a Semana';` com ele no carrinho; recarregar (reativar depois) | Aviso "… não está mais disponível e saiu do total." | PAG-41 |

### Checkout e Pix — Juntos Se Faz (REQ-12, REQ-13, REQ-14)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-18 | Checkout exige login | Deslogado com itens, clicar "Ir para o pagamento" | Vai para `/entrar`; depois do login volta para `/checkout` | REQ-12 |
| CT-19 📸 | Tela de pagamento | Em `/checkout` | Resumo com itens e total; nome e e-mail preenchidos; "Pix via Juntos Se Faz" e "Pix via Pagsmile" | REQ-12 |
| CT-20 📸 | Gerar Pix (Juntos Se Faz) | Escolher Juntos Se Faz e "Gerar Pix" | Página do Pix: "Aguardando pagamento", QR Code, código `SIMULATED_PIX_NOT_PAYABLE_…`, aviso "Ambiente de testes", botões de simulação; carrinho vazio | REQ-12, REQ-13 |
| CT-21 | Copiar código | Clicar "Copiar código Pix" e colar num editor | Texto colado igual ao da caixa; aparece "Código copiado!" | REQ-13 |
| CT-22 📸 | Simular aprovação | Clicar "Simular pagamento aprovado" | Página mostra "Pagamento aprovado" e o botão "Ir para Meus livros" | REQ-14, PAG-05 |
| CT-23 | Atualização automática (polling) | Abrir a página do Pix de um pagamento pendente em DUAS abas; simular aprovação numa | A outra aba muda sozinha para "Pagamento aprovado" em até ~3 s | REQ-13, PAG-13 |
| CT-24 | Simular recusa | Novo pedido; "Simular recusa" | "Pagamento recusado"; pedido continua aberto e aparece "Gerar novo Pix" | REQ-14, REQ-15 |
| CT-25 | Simular duas vezes | Depois de aprovado, reenviar o formulário de simulação (voltar no navegador e clicar de novo) | Mensagem de que o pagamento não está mais aguardando (409); nada muda | PAG-11 |
| CT-26 | Clique duplo | Em `/checkout`, clicar "Gerar Pix" duas vezes bem rápido | Só um pedido e um pagamento em "Meus pedidos" | PAG-03 |

### Checkout e Pix — Pagsmile (REQ-07, REQ-20)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-27 | CPF obrigatório e validado | Escolher Pagsmile sem CPF; depois com `111.111.111-11` | "Informe o CPF para pagar com a Pagsmile."; depois "CPF inválido." | PAG-21 |
| CT-28 📸 | Gerar Pix (Pagsmile) | Pagsmile com CPF de teste `110.323.418-82` | QR Code servido pelo sandbox, código copia e cola, "Válido até" ~2 h depois, aviso de que o sandbox não simula pagamento. **Não pague o QR com o app do banco** | REQ-07, PAG-31 |
| CT-29 | Status continua aguardando | Deixar a página aberta por 30 s | Continua "Aguardando pagamento" (a consulta à Pagsmile devolve PROCESSING) | REQ-20, PAG-34 |
| CT-30 | CPF não fica guardado | No SQL: `SELECT gateway_response FROM payments WHERE gateway = 'pagsmile' ORDER BY created_at DESC LIMIT 1;` | Sem o CPF em lugar nenhum | ADR-018, PAG-30 |

### Pix vencido, novo Pix e falhas de gateway (REQ-15, REQ-18)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-31 | Pix vencido | Com um Pix da Pagsmile pendente, no SQL: `UPDATE payments SET expires_at = now() - interval '1 minute' WHERE id = '<id da URL>';` e recarregar | Consulta a Pagsmile (ainda PROCESSING) e mostra "Pix expirado" com "Gerar novo Pix" | PAG-24, PAG-49 |
| CT-32 | Novo Pix em outro gateway | No Pix expirado, escolher Juntos Se Faz e "Gerar novo Pix" | Novo Pix do mesmo pedido; em "Meus pedidos" continua 1 pedido | REQ-15 |
| CT-33 | Gateway com token inválido | No `.env`, trocar `JSF_API_TOKEN` por `invalido` e reiniciar o app (`docker compose -f docker-compose.yml -f docker-compose.dev.yml restart app`); fazer checkout com Juntos Se Faz. **Volte o token depois** | Página do Pix com "Não conseguimos gerar o Pix agora" e "Gerar novo Pix"; aviso "Pagamento indisponível no momento…" | PAG-15, REQ-18 |
| CT-34 | Gateway sem credencial | No `.env`, apagar `PAGSMILE_APP_ID` e reiniciar | No checkout, "Pix via Pagsmile" desabilitado com "indisponível no momento"; Juntos Se Faz funciona. **Volte a credencial depois** | PAG-25 |
| CT-56 | Trocar de gateway com o Pix válido | Na página de um Pix do Juntos Se Faz pendente, abrir "Pagar com outra forma", informar o CPF `110.323.418-82` e clicar "Cancelar este Pix e gerar outro" | Só a Pagsmile é oferecida; abre a página do novo Pix da Pagsmile; em "Meus pedidos" continua 1 pedido; a página nova oferece voltar para o Juntos Se Faz | REQ-15, PAG-24 |
| CT-35 | Página de erro | Abrir `/qualquer-coisa` | Página "Página não encontrada" com código do atendimento, sem detalhes técnicos | REQ-18, ARQ-24 |

### Conta e download (REQ-16)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-36 📸 | Meus pedidos | Abrir `/meus-pedidos` | Pedidos com itens, total, "Pago" ou "Aguardando pagamento" e status do último Pix; pedido pendente tem o link "Ver pagamento", pedido pago tem "Baixar e-books" | REQ-16 |
| CT-37 📸 | Meus livros e download | Abrir `/meus-livros` e "Baixar PDF" | Só e-books de pedidos pagos; o PDF abre com o título do e-book | REQ-16, PAG-20 |
| CT-38 | Download sem pagar | Com um pedido pendente do e-book 03, abrir `/meus-livros/5e1b0000-0000-4000-8000-000000000003/download` | Página "Acesso negado" (403) | PAG-20 |
| CT-39 | Tentativa de ../ | Abrir `/meus-livros/..%2F..%2Fetc%2Fpasswd/download` | "Página não encontrada" (404) | ARQ-23 |
| CT-40 | Pagamento de outra pessoa | Copiar a URL `/pagamento/<id>` de uma conta e abrir na janela anônima logado com outra | "Página não encontrada" (404, nunca 403) | PAG-19 |

### Afiliados (REQ-21)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-41 | Ativar perfil | Conta nova → "Afiliados" → "Quero ser afiliado" | Código no formato `nome-xxxx` e link `http://localhost:3000/?ref=…` | REQ-21 |
| CT-42 📸 | Venda com link | Janela anônima: abrir `/?ref=parceiro-teste`, criar conta, comprar com Juntos Se Faz e simular aprovação. Depois entrar como `afiliado@estante.dev` → "Afiliados" | Venda listada com comissão de 10% arredondada para baixo (ex.: R$ 0,79 de R$ 7,90), situação "Pendente (7 dias)" | PAG-38, PAG-40 |
| CT-43 | Sem autoindicação | Como `afiliado@estante.dev`, abrir `/?ref=parceiro-teste` e comprar | Nenhuma comissão nova no painel | PAG-37 |

### Área interna (REQ-22)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-44 | Cliente não entra | Como `cliente@estante.dev`, abrir `/admin/pedidos` | "Acesso negado" (403) | PAG-45 |
| CT-45 | Suporte só vê | Como `suporte@estante.dev`, abrir `/admin/pedidos` | Lista de pedidos com e-mail dos clientes, **sem** botão "Reembolsar" | PAG-46 |
| CT-46 📸 | Admin reembolsa | Como `admin@estante.dev`, "Reembolsar" o pedido pago do CT-42 | Pedido "Reembolsado"; o comprador não vê mais o e-book em "Meus livros"; o painel do afiliado mostra a comissão "Cancelada" | PAG-39, PAG-46 |
| CT-47 | Perde acesso na hora | Logado como admin, no SQL: `UPDATE employees SET status = 'inactive' WHERE user_id = (SELECT id FROM users WHERE email = 'admin@estante.dev');` e recarregar `/admin/pedidos` (voltar para `active` depois) | 403 na mesma sessão | PAG-46 |

### API, segurança e infraestrutura (REQ-17, REQ-19, REQ-23, REQ-24)

| ID | Caso | Passos | Resultado esperado | Rastreio |
| --- | --- | --- | --- | --- |
| CT-48 📸 | Swagger | Abrir `/api-docs` | Swagger UI com as rotas, exemplos e o formato de erro | REQ-23 |
| CT-49 | Health check | Abrir `/api/health` | `{"status":"ok","app":"ok","db":"ok","gateways":{…}}` | REQ-04 |
| CT-50 | CSP e console | DevTools → Console e Network em várias páginas | Console sem erros de CSP; cabeçalho `Content-Security-Policy` com `script-src 'self'` | ARQ-07, PAG-27 |
| CT-51 | POST sem CSRF | Terminal: `curl -i -X POST http://localhost:3000/carrinho/5e1b0000-0000-4000-8000-000000000001 -H 'Accept: application/json'` | 403 com `"code":"csrf_invalid"` | PAG-28 |
| CT-52 | Webhook sem assinatura | Terminal: `curl -i -X POST http://localhost:3000/api/webhooks/pagsmile -H 'Content-Type: application/json' -d '{"trade_status":"SUCCESS"}'` | 401 `invalid` e nenhum pedido muda | PAG-07 |
| CT-53 | Ambiente do avaliador do zero | `docker compose -p estante-avaliador -f docker-compose.yml up --build` (pare o `make up` antes, por causa da porta 3000); no fim `docker compose -p estante-avaliador -f docker-compose.yml down -v` | Sobe sozinho: migration, seed, 12 PDFs e app em http://localhost:3000 | ARQ-17 |
| CT-54 | Testes e lint | `make test` e `make lint` | 418 testes passando; lint sem erros | ARQ-27 |
| CT-55 | CI | Abrir a aba Actions do repositório no GitHub | Último workflow "CI" verde | REQ-24 |

### Fora do alcance do teste manual

- **Pagamento aprovado pela Pagsmile:** o sandbox não simula pagamento e não deve ser pago. Isso é coberto pelos testes automatizados do webhook e da consulta (Parte 2).
- **Webhook assinado de verdade:** a credencial pública não tem SecretKey. O HMAC é testado com chave própria (Parte 2).

### Registro de execução — 01/12/2026

Executado por um agente de IA no navegador embutido do app Claude, em http://localhost:3000, com as credenciais reais de staging e sandbox. O Lucas acompanhou e trouxe o relatório.

| Resultado | Casos |
| --- | --- |
| OK (45) | CT-01 a CT-10, CT-12 a CT-15, CT-18 a CT-29, CT-32, CT-35 a CT-46, CT-48 a CT-52 |
| Feitos em parte (3) | CT-11 (HttpOnly confirmado; SameSite conferido só pelo teste automatizado), CT-13 (formulário enviado sem os scripts da página, sem desligar o JavaScript do navegador), CT-21 ("Código copiado!" apareceu, mas a área de transferência não pôde ser lida) |
| Não executados (10) | CT-16, CT-17, CT-30, CT-31, CT-47 (SQL), CT-33, CT-34 (`.env`), CT-53, CT-54 (Docker e `make`) e CT-55 (GitHub). CT-53 e CT-54 foram rodados no terminal em 01/12 e passaram; CT-55 está verde (execução 46559670620) |
| FALHOU | nenhum |

Observações do relatório e o que foi feito:

1. **O 429 veio na 4ª senha errada.** O relatório supôs que tentativas com outros e-mails contavam. Um teste provou que não contam. A causa real: o `/cadastro` usava o mesmo limitador do login (chave IP + e-mail), então o cadastro do CT-05 e a tentativa repetida do CT-06 gastaram tentativas do CT-09. **Corrigido:** o cadastro tem limite próprio por IP, e há um teste novo.
2. **Contador do carrinho "0" nas páginas de erro de formulário.** Confirmado: era calculado só em GET. **Corrigido**, com teste.
3. **Tabela de `/admin/pedidos` mais larga que a tela em 1024 px.** Ajustado no CSS: títulos e nomes passam a quebrar linha. Sem teste automatizado; conferir na tela.
4. **"Meus pedidos" com "Baixar e-books" no pedido pago.** Comportamento certo; o erro era do CT-36 deste roteiro, já corrigido.

---

## Parte 2 — Inventário dos testes automatizados

Gerado em 2026-12-01 a partir de `jest --json`: **428 testes em 43 arquivos, 428 passando, 0 falhando.**

Para regenerar a lista: `make test ARGS="--json --outputFile=jest.json"`.

| Tipo | Arquivos | Testes |
| --- | --- | --- |
| Unitários (sem banco, sem rede) | 27 | 262 |
| Integração (Postgres real, gateways com nock) | 16 | 166 |

### Unitários

#### `tests/unit/apiDocs.test.js` (16)

- ✅ documentação da API (REQ-23) › é OpenAPI 3 com título e servidor local
- ✅ documentação da API (REQ-23) › documenta get /api/health com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta get /api/payments/{id} com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta post /api/webhooks/pagsmile com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta get /carrinho com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta post /carrinho/{productId} com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta post /carrinho/{productId}/remover com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta post /checkout com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta post /pagamento/{id}/simular com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta post /pagamento/{id}/novo-pix com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta get /meus-livros/{productId}/download com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › documenta post /admin/pedidos/{id}/reembolso com respostas de sucesso e de erro
- ✅ documentação da API (REQ-23) › o formato de erro padrão está documentado
- ✅ documentação da API (REQ-23) › exemplos usam valores do sandbox
- ✅ documentação da API (REQ-23) › o Swagger UI abre em /api-docs/ sem script inline
- ✅ documentação da API (REQ-23) › fora de /api-docs a CSP continua sem unsafe-inline

#### `tests/unit/app.test.js` (14)

- ✅ app: requestId, segurança e erros › toda resposta traz X-Request-Id gerado pelo servidor
- ✅ app: requestId, segurança e erros › reaproveita um X-Request-Id válido enviado pelo cliente
- ✅ app: requestId, segurança e erros › troca um X-Request-Id inválido por um novo
- ✅ app: requestId, segurança e erros › CSP sem unsafe-inline para scripts (ARQ-07)
- ✅ app: requestId, segurança e erros › fora de produção não força HTTPS (o avaliador roda em http://localhost)
- ✅ app: requestId, segurança e erros › em produção força HTTPS (Render) com HSTS e upgrade-insecure-requests
- ✅ app: requestId, segurança e erros › GET /api/health responde 200 com o banco ok
- ✅ app: requestId, segurança e erros › GET /api/health responde 503 com o banco fora
- ✅ app: requestId, segurança e erros › rota inexistente da API: 404 em JSON com requestId
- ✅ app: requestId, segurança e erros › rota inexistente de página: 404 em HTML
- ✅ app: requestId, segurança e erros › erro inesperado vira 500 genérico, sem mensagem interna nem stack (ARQ-06)
- ✅ app: requestId, segurança e erros › erro conhecido mantém status e mensagem amigável
- ✅ app: requestId, segurança e erros › JSON malformado responde 400, e não 500
- ✅ app: requestId, segurança e erros › corpo acima de 32 KB responde 413

#### `tests/unit/architecture/layers.test.js` (3)

- ✅ camadas › nenhum service importa express, pg ou axios (ARQ-02)
- ✅ camadas › nenhum controller importa repository ou gateway (ARQ-01)
- ✅ camadas › o Pool do Postgres só é criado em src/container.js (ARQ-09)

#### `tests/unit/config/env.test.js` (10)

- ✅ loadEnv: configuração validada na inicialização › aceita o ambiente mínimo e preenche os valores padrão
- ✅ loadEnv: configuração validada na inicialização › não sobe sem DATABASE_URL e diz o que falta (ARQ-08)
- ✅ loadEnv: configuração validada na inicialização › não sobe com SESSION_SECRET menor que 32 caracteres (ARQ-08)
- ✅ loadEnv: configuração validada na inicialização › a mensagem de erro não mostra o valor do segredo (PAG-18)
- ✅ loadEnv: configuração validada na inicialização › DATABASE_URL precisa ser uma URL do Postgres
- ✅ loadEnv: configuração validada na inicialização › PAYMENT_SIMULATION_ENABLED (PAG-29, ADR-021) › o texto 'false' vira false (não usamos z.coerce.boolean)
- ✅ loadEnv: configuração validada na inicialização › PAYMENT_SIMULATION_ENABLED (PAG-29, ADR-021) › o texto 'true' vira true, mesmo em produção
- ✅ loadEnv: configuração validada na inicialização › PAYMENT_SIMULATION_ENABLED (PAG-29, ADR-021) › valor diferente de true ou false é recusado
- ✅ loadEnv: configuração validada na inicialização › gateways (PAG-25) › credenciais vazias no .env viram "não configurado", sem derrubar o app
- ✅ loadEnv: configuração validada na inicialização › gateways (PAG-25) › notify_url da Pagsmile é montada a partir de APP_BASE_URL

#### `tests/unit/container.test.js` (4)

- ✅ container (composition root) › cria um único Pool e o encerra no close() (ARQ-09)
- ✅ container (composition root) › monta os services com as dependências injetadas (ARQ-02)
- ✅ container (composition root) › monta o registro com os dois gateways, mesmo sem credenciais (REQ-08)
- ✅ container (composition root) › o health check mostra a situação dos gateways

#### `tests/unit/domain/cpf.test.js` (16)

- ✅ CPF (PAG-21) › remove pontos, traço e espaços
- ✅ CPF (PAG-21) › valor ausente vira texto vazio
- ✅ CPF (PAG-21) › 11032341882 é válido (dígitos verificadores conferem)
- ✅ CPF (PAG-21) › 110.323.418-82 é válido (dígitos verificadores conferem)
- ✅ CPF (PAG-21) › 52998224725 é válido (dígitos verificadores conferem)
- ✅ CPF (PAG-21) › 529.982.247-25 é válido (dígitos verificadores conferem)
- ✅ CPF (PAG-21) › 12345678909 é válido (dígitos verificadores conferem)
- ✅ CPF (PAG-21) › 11032341883 é inválido (segundo dígito errado)
- ✅ CPF (PAG-21) › 11032341872 é inválido (primeiro dígito errado)
- ✅ CPF (PAG-21) › 11111111111 é inválido (sequência repetida)
- ✅ CPF (PAG-21) › 00000000000 é inválido (sequência repetida)
- ✅ CPF (PAG-21) › 1103234188 é inválido (só 10 dígitos)
- ✅ CPF (PAG-21) › 110323418821 é inválido (12 dígitos)
- ✅ CPF (PAG-21) › abc.def.ghi-jk é inválido (letras)
- ✅ CPF (PAG-21) ›  é inválido (vazio)
- ✅ CPF (PAG-21) › valores que não são texto são inválidos

#### `tests/unit/domain/merchantReference.test.js` (2)

- ✅ merchantReference: nosso id de cada tentativa de pagamento (PAG-36) › formato estante-<uuid>, com até 64 caracteres
- ✅ merchantReference: nosso id de cada tentativa de pagamento (PAG-36) › é único em 10 mil gerações (a credencial pública da Pagsmile é compartilhada)

#### `tests/unit/domain/money.test.js` (9)

- ✅ money: dinheiro sempre em centavos inteiros › soma 10 + 20 + 350 centavos = 380, sem erro de ponto flutuante (PAG-01)
- ✅ money: dinheiro sempre em centavos inteiros › sumCents recusa valores que não são centavos inteiros
- ✅ money: dinheiro sempre em centavos inteiros › para o gateway (PAG-23) › Juntos Se Faz recebe reais como número: 3990 -> 39.9
- ✅ money: dinheiro sempre em centavos inteiros › para o gateway (PAG-23) › Pagsmile recebe reais como texto com 2 casas: 3990 -> '39.90'
- ✅ money: dinheiro sempre em centavos inteiros › para o gateway (PAG-23) › conversões recusam centavos inválidos
- ✅ money: dinheiro sempre em centavos inteiros › vindo do gateway (PAG-32) › "1.00", 1 e 1.0 viram 100 centavos
- ✅ money: dinheiro sempre em centavos inteiros › vindo do gateway (PAG-32) › arredonda o erro de ponto flutuante: 39.9 -> 3990, 0.29 -> 29
- ✅ money: dinheiro sempre em centavos inteiros › vindo do gateway (PAG-32) › recusa valores que não são dinheiro
- ✅ money: dinheiro sempre em centavos inteiros › formatBRL mostra no padrão brasileiro

#### `tests/unit/domain/paymentStatus.test.js` (22)

- ✅ transições de status do pagamento (PAG-05) › pending -> approved é permitida
- ✅ transições de status do pagamento (PAG-05) › pending -> declined é permitida
- ✅ transições de status do pagamento (PAG-05) › pending -> cancelled é permitida
- ✅ transições de status do pagamento (PAG-05) › pending -> expired é permitida
- ✅ transições de status do pagamento (PAG-05) › approved -> refunded é permitida
- ✅ transições de status do pagamento (PAG-05) › cancelled -> approved é recusada com 409
- ✅ transições de status do pagamento (PAG-05) › expired -> approved é recusada com 409
- ✅ transições de status do pagamento (PAG-05) › declined -> approved é recusada com 409
- ✅ transições de status do pagamento (PAG-05) › approved -> pending é recusada com 409
- ✅ transições de status do pagamento (PAG-05) › approved -> approved é recusada com 409
- ✅ transições de status do pagamento (PAG-05) › refunded -> approved é recusada com 409
- ✅ transições de status do pagamento (PAG-05) › pending -> refunded é recusada com 409
- ✅ transições de status do pagamento (PAG-05) › status desconhecido nunca é permitido
- ✅ transições de status do pagamento (PAG-05) › lista os 6 status do banco
- ✅ transições de status do pedido › pending -> paid é permitida
- ✅ transições de status do pedido › pending -> cancelled é permitida
- ✅ transições de status do pedido › paid -> refunded é permitida
- ✅ transições de status do pedido › cancelled -> paid é recusada com 409
- ✅ transições de status do pedido › refunded -> paid é recusada com 409
- ✅ transições de status do pedido › paid -> pending é recusada com 409
- ✅ transições de status do pedido › pending -> refunded é recusada com 409
- ✅ transições de status do pedido › lista os 4 status do banco

#### `tests/unit/domain/users.test.js` (11)

- ✅ User (classe base) › ativo ou bloqueado
- ✅ User (classe base) › nunca carrega o hash da senha
- ✅ Customer › é um User e só compra se estiver ativo
- ✅ Customer › aceite de marketing é falso quando não informado
- ✅ Affiliate › comissão de 10% sobre 999 centavos = 99, arredondada para baixo (PAG-40)
- ✅ Affiliate › comissão recusa valor que não é centavo inteiro
- ✅ Affiliate › link de indicação usa o código
- ✅ Affiliate › só ganha comissão se o usuário e o afiliado estiverem ativos
- ✅ Employee › pergunta pela permissão, não pelo papel
- ✅ Employee › funcionário inativo ou usuário bloqueado não pode nada (PAG-46)
- ✅ Employee › sem papéis nem permissões informados, não pode nada

#### `tests/unit/errors.test.js` (10)

- ✅ errorHandler (REQ-18) › [ValidationError: Confira os campos.] responde 422 em JSON padrão
- ✅ errorHandler (REQ-18) › [ForbiddenError: Você não tem permissão para isso.] responde 403 em JSON padrão
- ✅ errorHandler (REQ-18) › [ConflictError: Já existe.] responde 409 em JSON padrão
- ✅ errorHandler (REQ-18) › [GatewayError: Indisponível.] responde 503 em JSON padrão
- ✅ errorHandler (REQ-18) › [GatewayError: Falhou.] responde 502 em JSON padrão
- ✅ errorHandler (REQ-18) › ValidationError traz as mensagens por campo no JSON
- ✅ errorHandler (REQ-18) › o mesmo erro em HTML vira página amigável com as mensagens por campo (ARQ-22)
- ✅ errorHandler (REQ-18) › GatewayError com retryAfter envia o cabeçalho Retry-After
- ✅ errorHandler (REQ-18) › em produção, erro inesperado não expõe detalhes (ARQ-24) › JSON genérico, sem mensagem interna nem stack
- ✅ errorHandler (REQ-18) › em produção, erro inesperado não expõe detalhes (ARQ-24) › página HTML genérica com o código do atendimento (requestId)

#### `tests/unit/gateways/JuntosSeFazGateway.test.js` (28)

- ✅ JuntosSeFazGateway › nome, rótulo e configuração
- ✅ JuntosSeFazGateway › createPayment › envia amount em reais (número), Bearer token e reference (PAG-23)
- ✅ JuntosSeFazGateway › createPayment › não envia CPF nem e-mail do cliente ao gateway (ADR-018)
- ✅ JuntosSeFazGateway › createPayment › timeout na criação não repete o POST (PAG-16, PAG-17)
- ✅ JuntosSeFazGateway › tradução de erros em GatewayError com mensagem amigável (PAG-15) › HTTP 401 vira GatewayError NaN
- ✅ JuntosSeFazGateway › tradução de erros em GatewayError com mensagem amigável (PAG-15) › HTTP 503 vira GatewayError NaN
- ✅ JuntosSeFazGateway › tradução de erros em GatewayError com mensagem amigável (PAG-15) › HTTP 422 vira GatewayError NaN
- ✅ JuntosSeFazGateway › tradução de erros em GatewayError com mensagem amigável (PAG-15) › HTTP 500 vira GatewayError NaN
- ✅ JuntosSeFazGateway › tradução de erros em GatewayError com mensagem amigável (PAG-15) › HTTP 400 vira GatewayError NaN
- ✅ JuntosSeFazGateway › tradução de erros em GatewayError com mensagem amigável (PAG-15) › 429 pede para aguardar e repassa o Retry-After
- ✅ JuntosSeFazGateway › tradução de erros em GatewayError com mensagem amigável (PAG-15) › 401 gera log de configuração, sem expor o token
- ✅ JuntosSeFazGateway › tradução de erros em GatewayError com mensagem amigável (PAG-15) › falha de rede vira GatewayError 503
- ✅ JuntosSeFazGateway › simulate (botão "Simular pagamento", ADR-021) › approve chama /payments/:id/approve e devolve approved
- ✅ JuntosSeFazGateway › simulate (botão "Simular pagamento", ADR-021) › decline chama /payments/:id/decline e devolve declined
- ✅ JuntosSeFazGateway › simulate (botão "Simular pagamento", ADR-021) › resultado desconhecido é recusado sem chamar o gateway
- ✅ JuntosSeFazGateway › simulate (botão "Simular pagamento", ADR-021) › id com caracteres estranhos é recusado (não monta URL com ele)
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › pending -> pending
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › approved -> approved
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › confirmed -> approved
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › captured -> approved
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › declined -> declined
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › failed -> declined
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › cancelled -> cancelled
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › expired -> expired
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › refunded -> refunded
- ✅ JuntosSeFazGateway › mapeamento de status (PAG-14) › status desconhecido mantém pending e loga aviso
- ✅ JuntosSeFazGateway › getPayment devolve null: o gateway não guarda estado, o banco é a verdade (ADR-004)
- ✅ JuntosSeFazGateway › health: true com GET /health ok, false com erro

#### `tests/unit/gateways/PagsmileGateway.test.js` (25)

- ✅ PagsmileGateway › nome, rótulo e configuração (precisa de app_id e security_key)
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › envia Basic auth, order_amount em texto, timestamp e out_trade_no (PAG-22, PAG-23)
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › devolve o Pix no formato interno, com expires_at = agora + expired (PAG-31)
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › a resposta guardada não leva a imagem do QR nem dados do cliente (ADR-018)
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › sem "expired" na resposta, expires_at fica nulo e gera aviso
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › sem CPF válido do cliente, nem chama o gateway
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › duplicate-out_trade_no com HTTP 400 vira GatewayError 409 (PAG-04)
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › duplicate-out_trade_no com HTTP 200 vira GatewayError 409 (PAG-04)
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › outro erro de negócio vira GatewayError 502
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › credencial errada (resposta real: HTTP 200, 40002 invalid-signature) vira 503 indisponível
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › 401 vira GatewayError 503 indisponível
- ✅ PagsmileGateway › createPayment (POST /trade/pay) › timeout na criação vira 503 e não repete o POST (PAG-16, PAG-17)
- ✅ PagsmileGateway › getPayment (POST /trade/query) › consulta pelo out_trade_no e trade_no, com Basic auth e timestamp
- ✅ PagsmileGateway › getPayment (POST /trade/query) › order_amount numérico vira centavos inteiros (PAG-32)
- ✅ PagsmileGateway › getPayment (POST /trade/query) › order_amount em texto também vira centavos
- ✅ PagsmileGateway › getPayment (POST /trade/query) › order_amount ausente vira amountCents null (a aprovação recusa), sem quebrar
- ✅ PagsmileGateway › getPayment (POST /trade/query) › recusa com refuse_detail vira declined
- ✅ PagsmileGateway › getPayment (POST /trade/query) › consulta pode repetir uma vez depois de timeout (é segura, PAG-17)
- ✅ PagsmileGateway › getPayment (POST /trade/query) › create_time 3 horas à frente não afeta a validade calculada por nós (PAG-33)
- ✅ PagsmileGateway › mapeamento de status (PAG-14) › PROCESSING -> pending
- ✅ PagsmileGateway › mapeamento de status (PAG-14) › SUCCESS -> approved
- ✅ PagsmileGateway › mapeamento de status (PAG-14) › CANCEL -> cancelled
- ✅ PagsmileGateway › mapeamento de status (PAG-14) › REFUNDED -> refunded
- ✅ PagsmileGateway › mapeamento de status (PAG-14) › status desconhecido mantém pending e loga aviso
- ✅ PagsmileGateway › não permite simular pagamento (o sandbox não tem simulação)

#### `tests/unit/gateways/PagsmileWebhook.test.js` (14)

- ✅ verifyWebhook (PAG-07, PAG-08, PAG-09) › assinatura correta do corpo bruto é aceita
- ✅ verifyWebhook (PAG-07, PAG-08, PAG-09) › aceita o cabeçalho com espaço depois da vírgula (exemplo da documentação)
- ✅ verifyWebhook (PAG-07, PAG-08, PAG-09) › o mesmo JSON re-serializado NÃO confere: a assinatura vale só para o corpo original
- ✅ verifyWebhook (PAG-07, PAG-08, PAG-09) › corpo alterado, chave errada ou cabeçalho ausente são recusados
- ✅ verifyWebhook (PAG-07, PAG-08, PAG-09) › assinatura de tamanho diferente é recusada sem lançar exceção (timingSafeEqual)
- ✅ verifyWebhook (PAG-07, PAG-08, PAG-09) › sem PAGSMILE_WEBHOOK_SECRET configurado, nada é aceito
- ✅ parseNotification › traduz para o formato interno, com valor em centavos e horário do corpo
- ✅ parseNotification › trade_status SUCCESS vira approved
- ✅ parseNotification › trade_status CANCEL vira cancelled
- ✅ parseNotification › trade_status EXPIRED vira expired
- ✅ parseNotification › trade_status REFUSED vira declined
- ✅ parseNotification › trade_status REFUNDED vira refunded
- ✅ parseNotification › trade_status PROCESSING vira pending
- ✅ parseNotification › JSON inválido ou sem campos obrigatórios devolve null

#### `tests/unit/gateways/registry.test.js` (7)

- ✅ registro de gateways (REQ-08) › get devolve o gateway configurado
- ✅ registro de gateways (REQ-08) › gateway inexistente: 400 "Gateway inválido"
- ✅ registro de gateways (REQ-08) › gateway sem credencial: 503 "indisponível no momento" (PAG-25)
- ✅ registro de gateways (REQ-08) › available lista os dois com enabled true/false, para o checkout
- ✅ buildGatewayRegistry a partir da configuração › sem credenciais da Pagsmile, o Juntos Se Faz continua funcionando (PAG-25)
- ✅ buildGatewayRegistry a partir da configuração › sem nenhuma credencial o app não quebra: os dois ficam desabilitados
- ✅ buildGatewayRegistry a partir da configuração › com as duas credenciais, os dois ficam habilitados

#### `tests/unit/lib/errorLogging.test.js` (3)

- ✅ GatewayError no log não carrega segredos (M3, PAG-18) › Juntos Se Faz: o token Bearer não aparece no log do errorHandler
- ✅ GatewayError no log não carrega segredos (M3, PAG-18) › Pagsmile: Basic auth e CPF do corpo não aparecem no log
- ✅ GatewayError no log não carrega segredos (M3, PAG-18) › o log ainda diz o que aconteceu (código e status HTTP do gateway)

#### `tests/unit/lib/logger.test.js` (3)

- ✅ logger: campos sensíveis mascarados (PAG-18) › mascara Authorization e Cookie de requisições
- ✅ logger: campos sensíveis mascarados (PAG-18) › mascara senha, CPF, security_key e tokens em qualquer objeto
- ✅ logger: campos sensíveis mascarados (PAG-18) › mantém os campos que não são sensíveis

#### `tests/unit/lib/sanitize.test.js` (4)

- ✅ sanitizeGatewayResponse (PAG-30, ADR-018) › remove CPF, documento, e-mail e dados bancários em qualquer nível
- ✅ sanitizeGatewayResponse (PAG-30, ADR-018) › remove o bloco customer real do /trade/query (identification e username)
- ✅ sanitizeGatewayResponse (PAG-30, ADR-018) › não altera o objeto original
- ✅ sanitizeGatewayResponse (PAG-30, ADR-018) › aceita null e valores simples

#### `tests/unit/security.test.js` (10)

- ✅ CSRF (PAG-28) › POST de formulário sem token recebe 403
- ✅ CSRF (PAG-28) › POST com token errado recebe 403
- ✅ CSRF (PAG-28) › token certo no formulário passa pelo CSRF (aqui cai no 404, rota inexistente)
- ✅ CSRF (PAG-28) › token certo no cabeçalho X-CSRF-Token também vale (fetch do navegador)
- ✅ CSRF (PAG-28) › webhook não exige CSRF, tem assinatura própria (ARQ-05)
- ✅ cookie de sessão (PAG-43) › HttpOnly e SameSite=Lax; sem Secure em desenvolvimento
- ✅ cookie de sessão (PAG-43) › Secure em produção, atrás do proxy HTTPS do Render
- ✅ cookie de sessão (PAG-43) › em produção o app recusa sessão em memória (ARQ-25)
- ✅ rate limit › login: a 6ª tentativa do mesmo e-mail em 1 minuto recebe 429 (PAG-44)
- ✅ rate limit › o limite geral envia os cabeçalhos RateLimit padrão

#### `tests/unit/seedOptions.test.js` (6)

- ✅ seedOptionsFromEnv › fora de produção: cria usuários de teste com a senha documentada no README
- ✅ seedOptionsFromEnv › fora de produção dá para desligar com SEED_TEST_USERS=false
- ✅ seedOptionsFromEnv › em produção, por padrão, NÃO cria usuários de teste (nem admin com senha pública)
- ✅ seedOptionsFromEnv › em produção com SEED_TEST_USERS=true exige SEED_USERS_PASSWORD forte
- ✅ seedOptionsFromEnv › em produção a senha pública do README é recusada
- ✅ seedOptionsFromEnv › valor diferente de true/false é recusado

#### `tests/unit/services/CatalogService.test.js` (5)

- ✅ CatalogService › pede ao repositório a página certa (8 por página)
- ✅ CatalogService › calcula a paginação: total de páginas, anterior e próxima
- ✅ CatalogService › catálogo vazio tem 1 página e nenhuma navegação
- ✅ CatalogService › getProduct devolve o produto ativo
- ✅ CatalogService › getProduct de produto inexistente ou inativo lança NotFoundError

#### `tests/unit/services/CheckoutService.test.js` (15)

- ✅ CheckoutService (REQ-12) › total com os preços do banco e itens congelados (PAG-02)
- ✅ CheckoutService (REQ-12) › grava tudo e faz COMMIT antes de chamar o gateway (ARQ-03)
- ✅ CheckoutService (REQ-12) › gateway inválido ou indisponível falha antes de gravar qualquer coisa
- ✅ CheckoutService (REQ-12) › guarda o Pix com a resposta sanitizada, sem CPF (PAG-30)
- ✅ CheckoutService (REQ-12) › envia o CPF ao gateway, mas ele não aparece em nada gravado
- ✅ CheckoutService (REQ-12) › falha do gateway deixa o pagamento pending sem Pix e devolve a mensagem
- ✅ CheckoutService (REQ-12) › erro inesperado do gateway sobe (não é engolido)
- ✅ CheckoutService (REQ-12) › carrinho vazio sem pagamento recente: ValidationError
- ✅ CheckoutService (REQ-12) › clique duplo: carrinho já esvaziado devolve o pagamento recém-criado (PAG-03)
- ✅ CheckoutService (REQ-12) › itens inativos ou já comprados ficam fora; se não sobrar nada, ConflictError
- ✅ CheckoutService (REQ-12) › e-book já num pedido em aberto (M4) › item com Pix aguardando em outro pedido não entra num pedido novo
- ✅ CheckoutService (REQ-12) › e-book já num pedido em aberto (M4) › se todos já estão num pedido em aberto, devolve aquele Pix e não cria nada
- ✅ CheckoutService (REQ-12) › afiliado › código válido de outra pessoa entra no pedido
- ✅ CheckoutService (REQ-12) › afiliado › o próprio código é ignorado (PAG-37)
- ✅ CheckoutService (REQ-12) › afiliado › afiliado suspenso ou bloqueado é ignorado

#### `tests/unit/services/HealthService.test.js` (3)

- ✅ HealthService › banco respondendo: status ok e situação de cada gateway
- ✅ HealthService › banco fora do ar: status degraded, sem lançar erro
- ✅ HealthService › funciona sem registro de gateways (antes do REQ-08)

#### `tests/unit/services/PaymentPolling.test.js` (9)

- ✅ consulta periódica da Pagsmile (REQ-20, ARQ-20) › 10 consultas de status em 15 s geram no máximo 1 chamada ao gateway
- ✅ consulta periódica da Pagsmile (REQ-20, ARQ-20) › depois de 15 s consulta de novo
- ✅ consulta periódica da Pagsmile (REQ-20, ARQ-20) › SUCCESS na consulta aprova pelo applyResult, com valor e evento do gateway (PAG-34)
- ✅ consulta periódica da Pagsmile (REQ-20, ARQ-20) › pagamento que já saiu de pending não consulta o gateway
- ✅ consulta periódica da Pagsmile (REQ-20, ARQ-20) › Pix vencido: antes de expirar, pergunta ao gateway; se ainda pendente, expira
- ✅ consulta periódica da Pagsmile (REQ-20, ARQ-20) › Pix vencido que foi pago no fim do prazo é aprovado, não expirado
- ✅ consulta periódica da Pagsmile (REQ-20, ARQ-20) › gateway sem estado (Juntos Se Faz devolve null): expira sem esperar
- ✅ consulta periódica da Pagsmile (REQ-20, ARQ-20) › usa a moeda devolvida pelo gateway na conferência
- ✅ consulta periódica da Pagsmile (REQ-20, ARQ-20) › falha do gateway na consulta não quebra a página: o status do banco continua valendo

#### `tests/unit/shutdown.test.js` (3)

- ✅ gracefulShutdown (ARQ-18) › para de aceitar conexões, espera as requisições, fecha o banco e sai com 0
- ✅ gracefulShutdown (ARQ-18) › erro ao fechar sai com 1, mas ainda fecha o banco
- ✅ gracefulShutdown (ARQ-18) › se travar, o timeout de segurança força a saída com 1

#### `tests/unit/simulationRoute.test.js` (2)

- ✅ rota de simulação (PAG-29) › NODE_ENV=production com 'true': a rota existe (pede login: 401)
- ✅ rota de simulação (PAG-29) › NODE_ENV=production com 'false': a rota não existe (404)

#### `tests/unit/storage/PrivateStorage.test.js` (8)

- ✅ PrivateStorage: arquivos só de dentro de STORAGE_DIR (ARQ-23) › resolve um arquivo que existe dentro da pasta
- ✅ PrivateStorage: arquivos só de dentro de STORAGE_DIR (ARQ-23) › "../segredo.txt" fica fora da pasta: null
- ✅ PrivateStorage: arquivos só de dentro de STORAGE_DIR (ARQ-23) › "../../etc/passwd" fica fora da pasta: null
- ✅ PrivateStorage: arquivos só de dentro de STORAGE_DIR (ARQ-23) › "/etc/passwd" fica fora da pasta: null
- ✅ PrivateStorage: arquivos só de dentro de STORAGE_DIR (ARQ-23) › "sub/../../segredo.txt" fica fora da pasta: null
- ✅ PrivateStorage: arquivos só de dentro de STORAGE_DIR (ARQ-23) › "" fica fora da pasta: null
- ✅ PrivateStorage: arquivos só de dentro de STORAGE_DIR (ARQ-23) › arquivo que não existe: null
- ✅ PrivateStorage: arquivos só de dentro de STORAGE_DIR (ARQ-23) › aceita STORAGE_DIR relativo (resolvido a partir da pasta do app)

### Integração

#### `tests/integration/account.test.js` (10)

- ✅ Meus pedidos (REQ-16) › lista títulos, total, status do pedido e do último pagamento, com no-store
- ✅ Meus pedidos (REQ-16) › só mostra os pedidos do próprio cliente (PAG-19)
- ✅ Meus pedidos (REQ-16) › lista 5 pedidos com no máximo 2 consultas ao banco, sem N+1 (ARQ-10)
- ✅ Meus pedidos (REQ-16) › sem login vai para /entrar
- ✅ Meus livros e download › só e-books de pedidos pagos aparecem, com link de download
- ✅ Meus livros e download › pedido pago: baixa o PDF de dentro do STORAGE_DIR (PAG-20)
- ✅ Meus livros e download › pedido não pago: 403 (PAG-20)
- ✅ Meus livros e download › e-book que o cliente não comprou: 404
- ✅ Meus livros e download › tentativa com ../ na URL: 404 (ARQ-23)
- ✅ Meus livros e download › file_key adulterado no banco não sai de STORAGE_DIR: 404 (ARQ-23)

#### `tests/integration/admin.test.js` (12)

- ✅ área interna (REQ-22) › sem login vai para /entrar
- ✅ área interna (REQ-22) › cliente comum recebe 403 (PAG-45)
- ✅ área interna (REQ-22) › suporte vê os pedidos (orders:read), sem botão de reembolso
- ✅ área interna (REQ-22) › suporte não reembolsa: 403 (PAG-46)
- ✅ área interna (REQ-22) › financeiro reembolsa: pedido e pagamento refunded, comissão cancelada (PAG-39)
- ✅ área interna (REQ-22) › reembolsar de novo ou um pedido não pago: 409
- ✅ área interna (REQ-22) › funcionário marcado inactive perde o acesso na mesma sessão (PAG-46)
- ✅ área interna (REQ-22) › usuário bloqueado perde o acesso na mesma sessão (PAG-46)
- ✅ área interna (REQ-22) › papel removido vale na hora: permissões lidas do banco a cada requisição
- ✅ área interna (REQ-22) › reembolso sem token CSRF: 403
- ✅ área interna (REQ-22) › id inválido: 404
- ✅ área interna (REQ-22) › a seed dá papéis só a funcionários (PAG-45, chave estrangeira)

#### `tests/integration/affiliates.test.js` (8)

- ✅ link de afiliado (REQ-21) › ?ref=codigo grava cookie httpOnly de 30 dias
- ✅ link de afiliado (REQ-21) › código com formato inválido é ignorado
- ✅ link de afiliado (REQ-21) › compra com o link: o pedido leva o afiliado e a comissão nasce ao pagar
- ✅ link de afiliado (REQ-21) › o afiliado comprando com o próprio link não vira afiliado do pedido (PAG-37)
- ✅ ativar perfil e painel do afiliado › qualquer cliente ativa o perfil com a mesma conta e recebe um código
- ✅ ativar perfil e painel do afiliado › quem não é afiliado vê o convite para ativar
- ✅ ativar perfil e painel do afiliado › painel mostra vendas e totais por status; comissão vira disponível após 7 dias (PAG-39)
- ✅ ativar perfil e painel do afiliado › painel exige login

#### `tests/integration/approval.test.js` (16)

- ✅ simulação de pagamento (REQ-14, ADR-021) › a página mostra o aviso de testes e os botões de simulação
- ✅ simulação de pagamento (REQ-14, ADR-021) › aprovar: pagamento approved, pedido paid e um evento, tudo junto
- ✅ simulação de pagamento (REQ-14, ADR-021) › formulário sem JavaScript volta para a página do Pix
- ✅ simulação de pagamento (REQ-14, ADR-021) › simular de novo depois de aprovado: 409 e nenhum evento a mais (PAG-11)
- ✅ simulação de pagamento (REQ-14, ADR-021) › recusar: pagamento declined e pedido continua pending
- ✅ simulação de pagamento (REQ-14, ADR-021) › pagamento de outro cliente: 404; da Pagsmile: 409; sem CSRF: 403 (PAG-29)
- ✅ simulação de pagamento (REQ-14, ADR-021) › resultado diferente de approve/decline recebe 422
- ✅ aprovação segura (applyResult) › duas aprovações ao mesmo tempo: um evento, um pedido pago, uma comissão (PAG-06)
- ✅ aprovação segura (applyResult) › o mesmo evento repetido não muda nada (PAG-11)
- ✅ aprovação segura (applyResult) › valor diferente do pedido não aprova e gera alerta (PAG-35)
- ✅ aprovação segura (applyResult) › moeda diferente também não aprova (PAG-35)
- ✅ aprovação segura (applyResult) › comissão só nasce no pagamento: 10% de 999 = 99, disponível em 7 dias (PAG-38, PAG-40)
- ✅ aprovação segura (applyResult) › afiliado suspenso no momento do pagamento não recebe comissão
- ✅ simulação desligada (PAG-29) › a rota não existe (404) e o botão não aparece
- ✅ conciliação (revisão de segurança, A3) › aprovação que chega depois do Pix expirado gera alerta para conciliar
- ✅ conciliação (revisão de segurança, A3) › pedido que não está mais aberto desfaz a aprovação inteira (regra 5)

#### `tests/integration/auth.test.js` (13)

- ✅ cadastro (REQ-10) › cria users e customers juntos e já entra na conta
- ✅ cadastro (REQ-10) › e-mail já cadastrado, mesmo com maiúsculas, recebe 409 e não duplica
- ✅ cadastro (REQ-10) › dados inválidos recebem 422 com mensagem por campo, validados no servidor (ARQ-21)
- ✅ login e sessão (PAG-43, PAG-44) › troca o id da sessão no login (regenerate)
- ✅ login e sessão (PAG-43, PAG-44) › e-mail inexistente e senha errada recebem a mesma resposta
- ✅ login e sessão (PAG-43, PAG-44) › usuário bloqueado recebe a mesma mensagem
- ✅ login e sessão (PAG-43, PAG-44) › login aceita o e-mail com maiúsculas e espaços
- ✅ login e sessão (PAG-43, PAG-44) › volta para a página pedida em "next", mas nunca para outro site
- ✅ login e sessão (PAG-43, PAG-44) › a sessão fica no Postgres e vale num app novo com o mesmo banco (ARQ-25)
- ✅ login e sessão (PAG-43, PAG-44) › sair destrói a sessão: o cookie antigo deixa de valer
- ✅ login e sessão (PAG-43, PAG-44) › sair sem token CSRF recebe 403
- ✅ limite de tentativas de login (relatório do teste manual de 01/12) › cadastro e e-mail repetido não consomem as 5 tentativas de login daquele e-mail
- ✅ limite de tentativas de login (relatório do teste manual de 01/12) › tentativas com outros e-mails do mesmo IP não contam para este e-mail

#### `tests/integration/cart.test.js` (13)

- ✅ carrinho do visitante (REQ-11) › formulário sem JavaScript: adiciona e redireciona para o carrinho
- ✅ carrinho do visitante (REQ-11) › com Accept JSON a mesma rota responde o contador (ARQ-22)
- ✅ carrinho do visitante (REQ-11) › o mesmo e-book não entra duas vezes (PAG-42)
- ✅ carrinho do visitante (REQ-11) › remover tira o item
- ✅ carrinho do visitante (REQ-11) › produto inativo ou id inválido: 404
- ✅ carrinho do visitante (REQ-11) › carrinho do visitante vai junto para a conta no login (REQ-10)
- ✅ carrinho do cliente logado › grava em cart_items sem preço e sem duplicar (PAG-42)
- ✅ carrinho do cliente logado › total usa o preço atual do banco (PAG-41)
- ✅ carrinho do cliente logado › produto desativado depois de adicionado sai do total e gera aviso (PAG-41)
- ✅ carrinho do cliente logado › e-book já comprado não entra e recebe mensagem clara (PAG-42)
- ✅ carrinho do cliente logado › funcionário também pode comprar: o perfil de cliente é criado na hora
- ✅ carrinho do cliente logado › carrinho vazio mostra aviso e link para o catálogo
- ✅ contador do carrinho em páginas de erro (relatório do teste manual de 01/12) › a página de erro de um formulário (POST) mostra o contador certo

#### `tests/integration/catalog.test.js` (18)

- ✅ catálogo (REQ-09) › GET / mostra os e-books ativos com capa, título, autor, preço e botão Adicionar
- ✅ catálogo (REQ-09) › não mostra produto inativo
- ✅ catálogo (REQ-09) › pagina com 8 por página: 11 ativos = 8 + 3
- ✅ catálogo (REQ-09) › página além da última mostra o aviso de vazio, sem erro
- ✅ catálogo (REQ-09) › busca por título (q), sem diferenciar maiúsculas
- ✅ catálogo (REQ-09) › filtro por formato
- ✅ catálogo (REQ-09) › a paginação mantém busca e filtro nos links
- ✅ catálogo (REQ-09) › busca com SQL injection não quebra nem vaza dados (PAG-26)
- ✅ catálogo (REQ-09) › % e _ na busca são texto, não curinga do LIKE
- ✅ catálogo (REQ-09) › parâmetros inválidos caem no padrão em vez de dar erro
- ✅ catálogo (REQ-09) › título com HTML aparece escapado (PAG-27)
- ✅ catálogo (REQ-09) › nenhum <script> inline e CSP sem unsafe-inline (ARQ-07)
- ✅ catálogo (REQ-09) › layout responsivo: meta viewport e CSS próprio
- ✅ página do produto › GET /produto/:id mostra detalhes, preço e botão Adicionar
- ✅ página do produto › produto inativo responde 404
- ✅ página do produto › id que não é UUID responde 404, e não 500
- ✅ página do produto › UUID inexistente responde 404
- ✅ página do produto › não expõe o caminho do arquivo (file_key) na página

#### `tests/integration/checkout.test.js` (10)

- ✅ checkout (REQ-12) › sem login vai para /entrar
- ✅ checkout (REQ-12) › a página mostra o total e as opções de gateway
- ✅ checkout (REQ-12) › Juntos Se Faz: preço do banco, pedido, itens e Pix gravados; carrinho esvaziado (PAG-02)
- ✅ checkout (REQ-12) › Pagsmile exige CPF válido, validado no servidor (PAG-21, ARQ-21)
- ✅ checkout (REQ-12) › Pagsmile: CPF vai ao gateway, mas não é gravado no banco (ADR-018)
- ✅ checkout (REQ-12) › gateway fora do ar: pagamento pending sem Pix e aviso para tentar de novo
- ✅ checkout (REQ-12) › clique duplo (dois POSTs juntos) cria um pedido e um pagamento só (PAG-03)
- ✅ checkout (REQ-12) › e-book com Pix aguardando não vira um segundo pedido: volta para o Pix existente (M4)
- ✅ checkout (REQ-12) › gateway inexistente recebe 422 do zod; carrinho vazio volta para o carrinho
- ✅ checkout (REQ-12) › gateway sem credencial responde 503 amigável e não grava nada (PAG-25)

#### `tests/integration/db/constraints.test.js` (13)

- ✅ restrições do banco › produto com price_cents = 0 é recusado
- ✅ restrições do banco › status fora da lista é recusado em orders e payments
- ✅ restrições do banco › segundo pagamento pending no mesmo pedido falha com 23505 (PAG-03)
- ✅ restrições do banco › depois de expirado, o pedido aceita um novo pagamento pending
- ✅ restrições do banco › merchant_reference repetido falha (PAG-04)
- ✅ restrições do banco › mesmo event_key duas vezes grava uma linha só com ON CONFLICT DO NOTHING (PAG-11)
- ✅ restrições do banco › pedido paid sem paid_at é recusado
- ✅ restrições do banco › pagamento approved sem approved_at é recusado
- ✅ restrições do banco › pedido com affiliate_id igual ao user_id é recusado (PAG-37)
- ✅ restrições do banco › código de afiliado com maiúsculas ou espaço é recusado
- ✅ restrições do banco › Lucas@x.com e lucas@x.com não podem coexistir
- ✅ restrições do banco › papel para quem não é funcionário falha pela chave estrangeira (PAG-45)
- ✅ restrições do banco › updated_at muda sozinho depois de um UPDATE

#### `tests/integration/db/migrate.test.js` (3)

- ✅ migrate (scripts/migrate.js) › registra cada migration aplicada em schema_migrations
- ✅ migrate (scripts/migrate.js) › rodar de novo não reaplica nada (idempotente)
- ✅ migrate (scripts/migrate.js) › cria as 15 tabelas do modelo

#### `tests/integration/db/seed.test.js` (9)

- ✅ seed › 12 e-books, 1 inativo, preços de R$ 3,50 a R$ 14,00 em centavos
- ✅ seed › usa só formatos aceitos pelo banco
- ✅ seed › copia o PDF de cada produto para STORAGE_DIR (ADR-019)
- ✅ seed › 4 usuários de teste com senha em hash bcrypt
- ✅ seed › afiliado com código parceiro-teste e 10% (1000 bps), também cliente
- ✅ seed › matriz de papéis e permissões da modelagem
- ✅ seed › admin tem papel admin e suporte tem papel suporte
- ✅ seed sem usuários de teste (produção, achado A2) › cria catálogo, papéis e permissões, mas nenhum usuário
- ✅ seed sem usuários de teste (produção, achado A2) › rodar de novo não desfaz mudanças feitas nos produtos

#### `tests/integration/db/withTransaction.test.js` (3)

- ✅ withTransaction › confirma (COMMIT) tudo quando a função termina bem
- ✅ withTransaction › desfaz (ROLLBACK) tudo quando a função lança erro
- ✅ withTransaction › devolve a conexão ao pool mesmo com erro (release no finally, ARQ-04)

#### `tests/integration/paymentPage.test.js` (9)

- ✅ página do Pix (REQ-13) › mostra QR gerado do pix_code, código para copiar e "Aguardando pagamento"
- ✅ página do Pix (REQ-13) › Pagsmile usa a imagem qr_code_url do gateway
- ✅ página do Pix (REQ-13) › outro cliente recebe 404, não 403: nem confirma que o pagamento existe (PAG-19)
- ✅ página do Pix (REQ-13) › sem login: página vai para /entrar e API responde 401
- ✅ página do Pix (REQ-13) › id inválido responde 404
- ✅ GET /api/payments/:id (polling, ARQ-15) › lê o status do banco, com no-store
- ✅ GET /api/payments/:id (polling, ARQ-15) › Pix vencido vira expired no banco, com evento registrado (PAG-24)
- ✅ GET /api/payments/:id (polling, ARQ-15) › o navegador não tem rota para mudar o status (PAG-13)
- ✅ consulta à Pagsmile pelo polling (REQ-20, PAG-34) › SUCCESS no /trade/query aprova o pedido; consultas seguidas não chamam de novo

#### `tests/integration/retry.test.js` (14)

- ✅ Pix vencido e novo Pix (REQ-15) › Pix vencido mostra "Gerar novo Pix" e cria outro pagamento para o mesmo pedido (PAG-24)
- ✅ Pix vencido e novo Pix (REQ-15) › o novo Pix pode ser em outro gateway (Pagsmile, com CPF)
- ✅ Pix vencido e novo Pix (REQ-15) › Pagsmile sem CPF: 422
- ✅ Pix vencido e novo Pix (REQ-15) › pagamento que ficou sem Pix (gateway fora) é cancelado e um novo é criado
- ✅ Pix vencido e novo Pix (REQ-15) › Pix válido pode ser trocado por OUTRO gateway: o atual é cancelado (M4)
- ✅ Pix vencido e novo Pix (REQ-15) › Pix ainda válido no MESMO gateway não pode ser trocado: 409
- ✅ Pix vencido e novo Pix (REQ-15) › o mesmo Pix vencido duas vezes: o segundo recebe 409, nunca dois pending (PAG-03)
- ✅ Pix vencido e novo Pix (REQ-15) › pedido já pago: 409
- ✅ Pix vencido e novo Pix (REQ-15) › pagamento de outro cliente: 404
- ✅ trocar de gateway pela página do Pix (Pix ainda válido) › Pix do Juntos Se Faz válido: a página oferece só a Pagsmile em "Pagar com outra forma"
- ✅ trocar de gateway pela página do Pix (Pix ainda válido) › formulário sem JavaScript troca para a Pagsmile: cancela o atual e abre o novo Pix
- ✅ trocar de gateway pela página do Pix (Pix ainda válido) › Pix da Pagsmile válido: a página oferece o Juntos Se Faz, sem campo de CPF
- ✅ trocar de gateway pela página do Pix (Pix ainda válido) › sem outro gateway disponível, o bloco não aparece
- ✅ trocar de gateway pela página do Pix (Pix ainda válido) › pagamento aprovado não oferece troca

#### `tests/integration/sessionAndLimits.test.js` (4)

- ✅ sessões só quando necessárias (M2) › GET /api/health sem cookie não cria sessão nem devolve Set-Cookie
- ✅ sessões só quando necessárias (M2) › a API sem login responde 401 sem criar sessão
- ✅ sessões só quando necessárias (M2) › páginas HTML continuam criando a sessão (precisam do token CSRF)
- ✅ polling e rate limit (M1) › 320 consultas de status seguidas (mais de 15 min de polling) não recebem 429

#### `tests/integration/webhook.test.js` (11)

- ✅ webhook da Pagsmile (REQ-19) › SUCCESS assinado: 200 "success", pagamento aprovado e pedido pago (PAG-12)
- ✅ webhook da Pagsmile (REQ-19) › corpo com espaços e ordem própria: a assinatura vale sobre os bytes originais (PAG-08)
- ✅ webhook da Pagsmile (REQ-19) › a mesma notificação três vezes muda o pedido uma vez só (PAG-11)
- ✅ webhook da Pagsmile (REQ-19) › assinatura inválida ou ausente: 401 e nada muda (PAG-07)
- ✅ webhook da Pagsmile (REQ-19) › notificação antiga e bem assinada não é aplicada pelo conteúdo: o status vem do gateway (PAG-10)
- ✅ webhook da Pagsmile (REQ-19) › reenvio atrasado de um pagamento que foi pago: aprova pela consulta ao gateway
- ✅ webhook da Pagsmile (REQ-19) › valor diferente do pedido: responde 200, mas não aprova (PAG-35)
- ✅ webhook da Pagsmile (REQ-19) › REFUSED vira declined; o pedido continua aberto
- ✅ webhook da Pagsmile (REQ-19) › pedido desconhecido: 200 "success" para a Pagsmile não reenviar, sem mudar nada
- ✅ webhook da Pagsmile (REQ-19) › trade_no diferente do gravado para o pedido é ignorado
- ✅ webhook da Pagsmile (REQ-19) › não exige CSRF nem sessão, e não cria cookie de sessão (ARQ-05)

