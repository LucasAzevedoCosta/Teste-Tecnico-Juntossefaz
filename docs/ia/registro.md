# Diário de uso de IA — Estante Pix

Entradas em ordem cronológica. As entradas de 27/11 a 30/11/2026 cobrem a fase de pesquisa e planejamento, feita com o Claude (chat no claude.ai, com navegador e ferramentas de documento). O registro detalhado dessa fase também está em `uso_de_ia_e_evals.pdf`.

Legenda de origem: **Lucas** = decisão do Lucas · **IA** = sugestão da IA aceita pelo Lucas · **IA (suposição)** = premissa da IA ainda não confirmada.

---

### 2026-11-27 — Pesquisa da empresa, do desafio e dos gateways

- **Ferramenta:** Claude (chat), com busca na web e leitura de páginas
- **Etapa:** pesquisa
- **Pedido do Lucas:** levantar tudo sobre a Juntos Se Faz (vaga, e-mail, repositório do teste, site, LinkedIn) para fazer o desafio parecido com a empresa.
- **O que a IA fez:** leu o README do teste, o catálogo do site, a documentação do gateway Juntos Se Faz e a da Pagsmile (Pix, notificações, ambientes); montou o "Guia do Desafio Técnico" com stack, modelagem, rotas, segurança, plano de 3 dias e checklist do README.
- **Achado principal:** o gateway Juntos Se Faz é um staging simulado, sem estado e sem webhooks; o banco da aplicação precisa ser a fonte da verdade.
- **Decisões:** mini-livraria digital com Pix (IA); stack Node.js, Express, EJS, PostgreSQL, Docker (IA, igual à vaga).
- **Validação:** cada campo e URL conferido na documentação oficial de cada gateway.

### 2026-11-27 — Dois gateways, equipe da empresa e engenharia do gateway

- **Ferramenta:** Claude (chat), com navegador do app
- **Etapa:** pesquisa
- **Pedido do Lucas:** usar os dois gateways com escolha no checkout; procurar desenvolvedores da empresa e posts técnicos; entender como o gateway foi construído.
- **O que a IA fez:** buscou na web, no GitHub e no LinkedIn (abas Pessoas, Sobre, Publicações); inspecionou cabeçalhos HTTP, HTML e JavaScript público do site e do gateway.
- **Achados:** nenhum desenvolvedor identificável publicamente; sinais de Node.js + Express + helmet + express-rate-limit hospedado na Vercel; os "282 endpoints" vêm de 20 recursos x 14 operações + 2 utilitários.
- **Decisões:** integrar os dois gateways com escolha no checkout (**Lucas**); padrão Strategy com um adapter por gateway (IA).

### 2026-11-28 — Correção, uso de IA e TDD

- **Ferramenta:** Claude (chat)
- **Etapa:** planejamento
- **Pedido do Lucas:** corrigir a informação sobre a página inicial (só a rota `/` estava em manutenção); detalhar como documentar o uso de IA; declarar TDD.
- **O que a IA fez:** corrigiu o guia; escreveu a seção de uso de IA; incluiu a metodologia TDD, 7 baterias de testes e o plano de 3 dias reordenado.
- **Decisões:** TDD com commits `test:` antes de `feat:` (**Lucas**).
- **Erros da IA:** afirmou que o site estava em manutenção; o Lucas corrigiu (ver `erros-da-ia.md`, E-01).

### 2026-11-29 — Evals, acesso aos gateways e teste real da Pagsmile

- **Ferramenta:** Claude (chat), com navegador do app
- **Etapa:** planejamento e teste de integração
- **Pedido do Lucas:** usar evals e registrar a conversa em PDF; links e passos para acessar os gateways; testar a Pagsmile.
- **O que a IA fez:** criou o catálogo de evals (PAG-01 a PAG-36) e o PDF de registro; descobriu que a Pagsmile não tem cadastro aberto e decodificou a credencial pública de sandbox da documentação; criou e consultou um Pix de R$ 1,00 no sandbox.
- **Achados do teste real:** `trade_status PROCESSING`, `expired 7200`, valor volta como número na consulta, horário do servidor em UTC, checkout de testes sem simulação de pagamento, valor exibido diferente do pedido.
- **Validação:** o Lucas validou o acesso ao gateway Juntos Se Faz com o próprio token.
- **Decisões:** usar evals (**Lucas**); credencial pública de sandbox da Pagsmile (IA, validada no teste).

### 2026-11-29 — Modelagem do banco de dados

- **Ferramenta:** Claude (chat)
- **Etapa:** planejamento
- **Pedido do Lucas:** documento separado de modelagem; incluir carrinho e afiliados; qual sessão de login os requisitos pedem; classe base de usuário com perfis de afiliado, cliente e funcionário, com papéis para funcionários.
- **O que a IA fez:** criou o documento "Modelagem do banco de dados", inspecionou o login do site da empresa, evoluiu o modelo até 15 tabelas, escreveu SQL, consultas, testes e as classes `User`, `Customer`, `Affiliate`, `Employee`; criou os evals PAG-37 a PAG-46.
- **Decisões:** carrinho e afiliados (**Lucas**); hierarquia de usuários com papéis só para funcionários (**Lucas**); sessão no servidor com cookie httpOnly (IA); uma tabela por perfil e RBAC (IA); comissão de 10% (**IA (suposição)**, confirmar na entrevista).

### 2026-11-29 — Arquitetura do sistema

- **Ferramenta:** Claude (chat)
- **Etapa:** planejamento
- **Pedido do Lucas:** arquitetura do sistema.
- **O que a IA fez:** criou o documento "Arquitetura do sistema" com componentes, camadas, pastas, módulos, middlewares, sequência do pagamento, gateways, erros, infraestrutura, testes e decisões.
- **Decisões:** arquitetura aprovada pelo **Lucas** em 30/11/2026.

### 2026-11-30 — Configuração do projeto para desenvolvimento com IA

- **Ferramenta:** Claude (chat), com terminal na nuvem e PostgreSQL 16 local
- **Etapa:** planejamento e documentação
- **Pedido do Lucas:** configurações do Claude Code, evals da arquitetura, CLAUDE.md completo, pasta de registro de IA, pasta de documentação e lista de issues com requisitos e decisões.
- **O que a IA fez:** criou `CLAUDE.md`, `.claude/` (permissões, ganchos, 5 comandos, 2 subagentes), `evals/architecture_evals.json` (ARQ-01 a ARQ-28) e `evals/run.js`, esta pasta, `docs/arquitetura/` (arquitetura, modelagem, 18 ADRs), `db/migrations/001_initial.sql` e `docs/issues/`.
- **Validação:** migration aplicada em PostgreSQL 16 real; restrições testadas (e-mail único, código de afiliado, papel só para funcionário, preço maior que zero, autoindicação, um pagamento pendente por pedido, `paid_at` obrigatório, comissão de R$ 9,99 = 99 centavos); 26 consultas do documento validadas com `PREPARE`; ganchos testados com entradas simuladas; `run.js` testado (listar, ver, registrar, resumo).
- **Erros da IA:** E-05 a E-08 em `erros-da-ia.md`.

### 2026-11-30 — Storage no Docker e deploy no Render

- **Ferramenta:** Claude Code (Opus 5.5), no terminal
- **Etapa:** planejamento
- **Pedido do Lucas:** visão geral do projeto antes de começar a implementação; banco e storage dentro do Docker; deploy no Render; deixar `docs/` fora do Git até o fim.
- **O que a IA fez:** encontrou no plano o storage montado da pasta do computador (e não em volume do Docker), a imagem sem os PDFs de exemplo (excluídos pelo `.dockerignore`), a falta de `trust proxy` para rodar atrás do proxy do Render e o risco de pacotes de migrate/seed ficarem em devDependencies. Atualizou REQ-02, REQ-03 e REQ-28 (`issues.json` e `issues.md`), criou ADR-019 e ADR-020 e ajustou `arquitetura.md`, CLAUDE.md e `.gitignore`.
- **Decisões:** storage dos e-books em volume do Docker (**Lucas**); deploy no Render (**Lucas**); `docs/` fora do Git até a entrega (**Lucas**); PDFs de exemplo versionados em `db/seeds/ebooks/` e copiados pelo seed (IA).
- **Decisão seguinte:** variável `PAYMENT_SIMULATION_ENABLED` (padrão `false`) liga a simulação do Juntos Se Faz no lugar do `NODE_ENV`, para o deploy no Render conseguir pagar pedidos (IA, aprovada pelo **Lucas**). Atualizou REQ-04, REQ-14, REQ-28, o eval PAG-29, `.env.example`, CLAUDE.md, `arquitetura.md` e criou o ADR-021.
- **Validação:** `node docs/issues/criar-issues.js --mostrar` lê o JSON atualizado; nenhum código escrito ainda.

---

### 2026-11-30 — Dia 1: REQ-01 a REQ-09 com TDD, tudo dentro do Docker

- **Ferramenta:** Claude Code (Opus 5.5), no terminal, com Docker
- **Etapa:** implementação
- **Pedido do Lucas:** implementar o Dia 1 (estrutura, Docker, banco, domínio, os dois adapters e o catálogo), com commits direto na main e tudo rodando no Docker, inclusive npm install, testes e lint.
- **O que a IA fez:**
  - Dockerfile com alvos dev e prod; dois composes (avaliador e desenvolvimento) e Makefile (ADR-022).
  - Configuração validada com zod, logger pino mascarado, errorHandler, CSP e container.
  - Domínio de dinheiro e status, classes de usuário e merchant reference.
  - Migration por script próprio e seed idempotente com PDFs e capas gerados.
  - Adapters Juntos Se Faz e Pagsmile, registro de gateways e catálogo em EJS.
  - Cada issue com commit `test:` (vermelho confirmado) antes do `feat:`; 188 testes.
- **Decisões:** desenvolvimento inteiro no Docker com dois composes (**Lucas**); migration por script próprio em vez de node-pg-migrate, porque o SQL já existia e o script tem 40 linhas fáceis de explicar (IA); nock 14, porque o 15 exige Node 22 (IA); HSTS e upgrade-insecure-requests só em produção (IA); catálogo com 8 itens por página e filtros inválidos caindo no padrão (IA).
- **Erros da IA:** E-09 a E-13 em `erros-da-ia.md`.
- **Validação:** `make test` (188 testes, 100% de cobertura em src/domain), `make lint`, migration e seed rodados no banco de desenvolvimento, imagem prod executada (usuário node, sem dependências de desenvolvimento, health ok, catálogo com 8 cards), PDF gerado aberto e conferido. Evals: 26 passaram e 1 falhou (ARQ-14: fixtures reconstruídas, a trocar por capturas reais no REQ-27).

---

### 2026-11-30 — Dia 2: REQ-10 a REQ-18, o fluxo de ponta a ponta

- **Ferramenta:** Claude Code (Opus 5.5), no terminal, com Docker
- **Etapa:** implementação
- **Pedido do Lucas:** implementar o Dia 2: login, carrinho, checkout, página do Pix com polling e simulação, meus pedidos e download, segurança.
- **O que a IA fez:**
  - Segurança: sessão no Postgres e CSRF com token próprio; rate limit geral, no login e no checkout.
  - Conta: cadastro e login com bcrypt e mensagem única; carrinho de visitante e de cliente.
  - Checkout: COMMIT antes do HTTP, preço do banco, CPF validado e não gravado, resposta sanitizada.
  - Pagamento: página do Pix com QR e polling. O PaymentService.applyResult é o único ponto que muda status (lock, valor e moeda, evento idempotente, pedido pago e comissão na mesma transação).
  - Simulação ligada só por PAYMENT_SIMULATION_ENABLED; "Gerar novo Pix" para o mesmo pedido.
  - Meus pedidos sem N+1; download protegido contra path traversal.
  - Cada issue com commit `test:` (vermelho confirmado) antes do `feat:`; 320 testes.
- **Decisões:** CSRF com token próprio na sessão, sem pacote (IA); services recebem uma função transaction em vez do pool (IA); CPF obrigatório só para a Pagsmile (IA); carrinho de visitante na sessão (IA); clique duplo devolve o pagamento recém-criado (IA); consulta periódica da Pagsmile deixada para o REQ-20 (IA, conforme o backlog).
- **Erros da IA:** E-14 a E-17 em `erros-da-ia.md`.
- **Validação:** `make test` (320 testes), `make lint`, `npm audit` de produção sem falhas, teste de fumaça na imagem prod (cadastro, carrinho, checkout, falha real do Juntos Se Faz com token inválido mostrando "Gerar novo Pix"). Evals: 32 do Dia 2 passaram; ARQ-20 e os de webhook ficam para o Dia 3.
- **Pendente do Lucas:** criar o `.env` (a regra de negação do projeto impede a IA), rodar `make up` e conferir o compose do avaliador (ARQ-17).

---

### 2026-11-30 — Dia 3: webhook, afiliados, admin, Swagger, CI, README e revisão de segurança

- **Ferramenta:** Claude Code (Opus 5.5), no terminal, com Docker; subagente revisor-seguranca (só leitura) para a revisão independente; subagente de leitura web para a documentação da Pagsmile.
- **Etapa:** implementação, revisão e documentação.
- **Pedido do Lucas:** seguir para o Dia 3.
- **O que a IA fez:**
  - REQ-19: webhook da Pagsmile. Antes, conferiu na documentação oficial que o HMAC é só do corpo bruto.
  - REQ-20: consulta à Pagsmile no máximo a cada 15 s.
  - REQ-21: afiliados (cookie de indicação, ativação e painel).
  - REQ-22: área interna com RBAC e reembolso que cancela a comissão.
  - REQ-23: OpenAPI/Swagger.
  - REQ-24: CI com GitHub Actions, simulada localmente num container Node 20 limpo.
  - REQ-25: README completo. Também extraiu o encerramento gracioso para uma função testada (ARQ-18).
  - Revisão independente (REQ-26): 0 críticos, 3 altos e 4 médios, todos corrigidos com TDD. O M3 (vazamento no log) não se reproduziu, mas o erro foi endurecido.
  - Novos evals: PAG-47, PAG-48, PAG-49 e ARQ-29.
  - Ao todo, 418 testes, rodando em ordem aleatória.
- **Decisões:** janela anti-replay pelo timestamp do corpo, porque o t do cabeçalho não é assinado (IA, a partir da documentação); webhook fora da janela confere no gateway em vez de recusar (achado A1); seed sem usuários de teste em produção, salvo flag e senha própria (achado A2); especificação OpenAPI fora de docs/, porque docs/ não entra na imagem (IA); reembolso registrado no sistema, sem estorno no gateway (IA, documentado).
- **Erros da IA:** E-18 a E-22 em `erros-da-ia.md`.
- **Validação:** `make test` (418 testes, também com `--randomize`), `make lint`, cobertura de 100% em domain e mais de 80% em services, CI simulada em container limpo, histórico com `test:` antes de todo `feat:` de issue.
- **Pendente do Lucas:** criar o `.env`, decidir sobre publicar docs/, git push (a CI roda no GitHub), teste manual nos sandboxes com prints (REQ-27), deploy no Render (REQ-28) e entrega (REQ-29).

---

### 2026-12-01 — Teste manual no navegador e correções

- **Ferramenta:** agente de IA no navegador embutido do app Claude (execução dos casos manuais); Claude Code (análise e correções).
- **Etapa:** teste manual (REQ-27) e correção.
- **Pedido do Lucas:** gerar os casos de teste; depois, analisar o relatório da execução no navegador.
- **O que a IA fez:**
  - Gerou `docs/testes/casos-de-teste.md`: 55 casos manuais e o inventário dos testes automatizados, tirado do `jest --json`.
  - O agente no navegador executou 45 casos, todos OK, sem nenhuma falha.
  - O Claude Code conferiu as 4 observações do relatório com testes. Corrigiu o cadastro gastando tentativas de login (o diagnóstico do relatório estava errado: um teste provou que outros e-mails não contam), o contador do carrinho nas páginas de erro e a largura da tabela interna. Também corrigiu o CT-36 do roteiro.
- **Validação:** testes novos falhando antes da correção; 421 testes passando depois; lint limpo.
- **Erros da IA:** E-24 em `erros-da-ia.md`.

---

### 2026-12-01 — Fixtures com respostas reais dos sandboxes

- **Ferramenta:** Claude Code (Opus 5.5)
- **Etapa:** testes (ARQ-14)
- **Pedido do Lucas:** capturar as respostas reais para as fixtures.
- **O que a IA fez:** escreveu `scripts/capturarFixtures.js` (roda no Docker com as credenciais do .env, sem imprimi-las, e mascara dados pessoais); capturou criar, aprovar, recusar, health, 401, 422 e 404 do Juntos Se Faz e trade/pay, trade/query, duplicidade e credencial errada da Pagsmile; apontou os testes para as fixtures reais.
- **Achados:** credencial errada da Pagsmile vem como HTTP 200 + 40002 invalid-signature (o adapter supunha 401 e mostrava a mensagem errada); o /trade/query devolve CPF em customer.identification e nome em username. Os dois foram corrigidos com TDD.
- **Validação:** testes novos falhando antes da correção; 428 testes passando depois; nenhuma credencial ou CPF nas fixtures (busca no diretório). ARQ-14 passou, e os 79 evals estão passando.

---

### 2026-12-01 — Deploy fora da entrega e e-mail de resposta

- **Ferramenta:** Claude Code (Opus 5.5)
- **Etapa:** entrega (REQ-28, REQ-29)
- **Pedido do Lucas:** ajudar com o e-mail de resposta à empresa; depois, tirar o deploy da entrega e ajustar README e documentação.
- **O que a IA fez:** rascunhou o e-mail só com o link do repositório; reescreveu a seção "Aplicação hospedada" do README (sem deploy, com o que já deixa o projeto pronto para um); marcou o ADR-020 e a REQ-28 como não executados; ajustou `arquitetura.md`, ADR-021, `.env.example` e CLAUDE.md. As entradas antigas deste registro ficaram como estavam, porque contam o que foi decidido na época.
- **Decisões:** não publicar o projeto; a entrega roda localmente com `docker compose up --build` (**Lucas**).
- **Validação:** busca por "Render" e "deploy" no repositório para não sobrar promessa de link; lint e testes inalterados (só documentação e comentários).

---

<!-- Próximas entradas: use /registrar-ia no Claude Code ou copie o modelo do README desta pasta. -->
