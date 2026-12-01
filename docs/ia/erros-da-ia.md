# Erros da IA

Cada erro percebido vira uma linha aqui. Quando o erro for de um tipo que pode se repetir no código, crie também um eval (`evals/`) e um teste.

| ID | Data | Ferramenta | Erro | Como foi percebido | Correção | Eval |
| --- | --- | --- | --- | --- | --- | --- |
| E-01 | 2026-11-27 | Claude (chat) | Disse que o site da empresa estava em manutenção; só a rota `/` estava | O Lucas navegou pelo site | Guia corrigido | — |
| E-02 | 2026-11-27 | Claude (chat) | Sugeriu criar conta de merchant na Pagsmile; não existe cadastro aberto | Pesquisa na documentação da Pagsmile | Uso da credencial pública de sandbox | — |
| E-03 | 2026-11-29 | Claude (chat) | Primeira versão do checkout mantinha a transação aberta durante a chamada ao gateway | Revisão da própria IA ao escrever a modelagem | `COMMIT` antes da chamada HTTP | ARQ-03 |
| E-04 | 2026-11-29 | Claude (chat) | Contagem errada de módulos ("8" para 9) no documento de arquitetura | Revisão do documento | Texto corrigido | ARQ-28 |
| E-05 | 2026-11-27 | Claude (chat) | Sugeriu o pacote `csurf`, descontinuado desde 2022 | Revisão de dependências em 30/11 | Troca para `csrf-csrf` ou token próprio | ARQ-26 |
| E-06 | 2026-11-30 | Claude (chat) | Comando `/revisar` usava `${ARGUMENTS:-main}`, sintaxe que o Claude Code não interpreta | Revisão do arquivo | Texto com valor padrão explicado | — |
| E-07 | 2026-11-29 | Claude (chat) | Consultas de vários comandos numeram parâmetros pela ordem do bloco (`$3`, `$4`), o que falharia se copiadas como estão | Validação com `PREPARE` no PostgreSQL | Nota no documento: cada comando começa em `$1` | — |
| E-08 | 2026-11-29 | Claude (chat) | Diagramas com rótulos sobre linhas e setas cruzando | Captura de tela do diagrama | Rótulos e rotas ajustados | — |
| E-09 | 2026-11-30 | Claude Code | Tentou rodar npm install no computador, sem perceber que o Lucas queria tudo no Docker (a documentação não dizia) | O Lucas recusou o comando | ADR-022: tudo no Docker | — |
| E-10 | 2026-11-30 | Claude Code | Volume de node_modules criado com dono root (a imagem não tinha a pasta), e npm install falhou com EACCES | Erro no make install | Pasta criada na imagem com dono node | — |
| E-11 | 2026-11-30 | Claude Code | Teste usou o retorno de nock.post() como se fosse um interceptador separado, e replyWithError com objeto simples (trava no nock 14) | Testes falhando com o adapter correto | nock.pendingMocks() e cliente HTTP falso | — |
| E-12 | 2026-11-30 | Claude Code | CSP com upgrade-insecure-requests e HSTS também fora de produção, o que quebraria CSS em http://localhost | Leitura do log da imagem prod | Só em produção, com teste | — |
| E-13 | 2026-11-30 | Claude Code | Regra do hook para <%- %> marcava include como erro (lookahead depois de \\s*) | Falso positivo ao criar a view de erro | Regex corrigida no hook | PAG-27 |
| E-14 | 2026-11-30 | Claude Code | Testes antigos montavam o app em produção sem sessionStore depois que isso passou a ser recusado | Suíte quebrou após o REQ-17 | Testes passam um MemoryStore | ARQ-25 |
| E-15 | 2026-11-30 | Claude Code | res.format com JSON primeiro: navegador sem cabeçalho Accept recebia JSON no carrinho | Testes do carrinho | HTML primeiro no res.format | ARQ-22 |
| E-16 | 2026-11-30 | Claude Code | Fixture do gateway com id fixo colidiu com o UNIQUE de gateway_payment_id entre testes | 500 no teste de clique duplo, visto com TEST_LOG_LEVEL=error | Ids únicos por resposta falsa | — |
| E-17 | 2026-11-30 | Claude Code | Script de edição não achou a chamada quebrada em várias linhas pelo Prettier e deixou o checkout chamando um método removido | 36 testes falhando | Edição manual da chamada | — |
| E-18 | 2026-11-30 | Claude Code | Webhook recusava com 401 os reenvios legítimos da Pagsmile (janela de 5 min contra o timestamp original) | Revisão independente (A1) | Fora da janela: confere no /trade/query | PAG-47 |
| E-19 | 2026-11-30 | Claude Code | Seed de produção recriava admin com a senha pública do README a cada deploy | Revisão independente (A2) | Flag SEED_TEST_USERS e senha própria em produção | PAG-48 |
| E-20 | 2026-11-30 | Claude Code | Pix marcado como expirado só pelo relógio local, sem perguntar ao gateway | Revisão independente (A3) | Consulta antes de expirar e alerta de conciliação | PAG-49 |
| E-21 | 2026-11-30 | Claude Code | Token CSRF criava sessão em toda requisição; polling estourava o rate limit; mesmo e-book em dois pedidos | Revisão independente (M1, M2, M4) | Sessão só para HTML, polling fora do limite, pedido em aberto reaproveitado | ARQ-29, PAG-42 |
| E-22 | 2026-11-30 | Claude Code | Dois testes dependiam da ordem de execução e um comentário SQL foi colocado fora da string JS | --randomize e erro de sintaxe na suíte | Testes isolados; comentário corrigido | ARQ-13 |
| E-23 | 2026-11-30 | Claude Code | Teste de 320 requisições sem tempo limite próprio: passava local (~0,5 s) e estourou os 5 s do Jest na CI do GitHub | Execução 46518650711 da CI | Tempo limite de 30 s no teste | ARQ-30 |
| E-24 | 2026-12-01 | Claude Code | Cadastro usava o mesmo limitador do login (chave IP + e-mail) e gastava as tentativas daquele e-mail; contador do carrinho zerado nas páginas de erro de POST; CT-36 do roteiro com resultado esperado errado | Teste manual no navegador (agente de IA) | Limitador próprio para cadastro, contador para toda resposta HTML, roteiro corrigido | — |
| E-25 | 2026-12-01 | Claude Code | Fixture inventada supunha que credencial errada na Pagsmile vinha como HTTP 401; a real vem como HTTP 200 + 40002 invalid-signature e era tratada como erro do pedido. O sanitize também não conhecia os nomes reais identification e username | Captura de respostas reais (scripts/capturarFixtures.js) | Tratamento de invalid-signature como indisponível; sanitize ampliado | ARQ-14 |
