# Documentação de arquitetura

Documentos de referência do Estante Pix. Se um documento e o código discordarem, atualize o documento no mesmo pull request. Os PDFs são cópias de 30/11/2026 para leitura e impressão; a fonte atualizada é sempre o `.md`.

| Documento | Conteúdo |
| --- | --- |
| [arquitetura.md](arquitetura.md) · [PDF](arquitetura.pdf) | Componentes, camadas, pastas, módulos, middlewares, fluxo de pagamento, gateways, erros, infraestrutura e testes |
| [modelagem-banco.md](modelagem-banco.md) · [PDF](modelagem-banco.pdf) | 15 tabelas, dicionário de dados, estados, SQL, consultas, decisões, seed e testes do banco |
| [../guia-do-desafio.md](../guia-do-desafio.md) | Guia do desafio: empresa, vaga, gateways, plano, uso de IA |
| [decisoes/](decisoes/) | Registros de decisão de arquitetura (ADRs) |
| [../../db/migrations/001_initial.sql](../../db/migrations/001_initial.sql) | Migration inicial (validada em PostgreSQL 16) |

## Registros de decisão (ADRs)

Cada ADR diz o contexto, a decisão, as alternativas descartadas e as consequências. Para uma decisão nova, copie o modelo abaixo como `ADR-0NN-titulo.md` e abra uma issue com o rótulo `decisão`.

| ADR | Decisão | Origem |
| --- | --- | --- |
| [ADR-001](decisoes/ADR-001-mini-livraria-digital-com-pagamento-pix.md) | Mini-livraria digital com pagamento Pix | Sugestão da IA, aceita pelo Lucas |
| [ADR-002](decisoes/ADR-002-integrar-os-dois-gateways-com-escolha-no-checkout.md) | Integrar os dois gateways, com escolha no checkout | Decisão do Lucas |
| [ADR-003](decisoes/ADR-003-monolito-express-em-camadas-com-paginas-ejs.md) | Monólito Express em camadas com páginas EJS | Sugestão da IA, aprovada pelo Lucas |
| [ADR-004](decisoes/ADR-004-banco-de-dados-como-fonte-da-verdade-do-status.md) | Banco de dados como fonte da verdade do status | Sugestão da IA |
| [ADR-005](decisoes/ADR-005-padrao-strategy-para-gateways-com-registro.md) | Padrão Strategy para gateways, com registro | Sugestão da IA |
| [ADR-006](decisoes/ADR-006-dinheiro-em-centavos-inteiros.md) | Dinheiro em centavos inteiros | Sugestão da IA |
| [ADR-007](decisoes/ADR-007-sql-com-pg-e-migrations-sem-orm.md) | SQL com pg e migrations, sem ORM | Sugestão da IA |
| [ADR-008](decisoes/ADR-008-sessao-no-servidor-com-cookie-httponly.md) | Sessão no servidor com cookie httpOnly | Sugestão da IA |
| [ADR-009](decisoes/ADR-009-carrinho-com-varios-itens.md) | Carrinho com vários itens | Decisão do Lucas |
| [ADR-010](decisoes/ADR-010-programa-de-afiliados-com-comissao-liberada-em-7-dias.md) | Programa de afiliados com comissão liberada em 7 dias | Decisão do Lucas (escopo); regras sugeridas pela IA |
| [ADR-011](decisoes/ADR-011-usuario-base-com-perfis-de-cliente-afiliado-e-funcionario.md) | Usuário base com perfis de cliente, afiliado e funcionário | Decisão do Lucas |
| [ADR-012](decisoes/ADR-012-papeis-e-permissoes-rbac-so-para-funcionarios.md) | Papéis e permissões (RBAC) só para funcionários | Decisão do Lucas (papéis em funcionários); RBAC sugerido pela IA |
| [ADR-013](decisoes/ADR-013-desenvolvimento-guiado-por-testes-tdd.md) | Desenvolvimento guiado por testes (TDD) | Decisão do Lucas |
| [ADR-014](decisoes/ADR-014-evals-para-avaliar-codigo-sugerido-por-ia.md) | Evals para avaliar código sugerido por IA | Decisão do Lucas |
| [ADR-015](decisoes/ADR-015-polling-com-consulta-ao-gateway-alem-do-webhook.md) | Polling com consulta ao gateway, além do webhook | Sugestão da IA |
| [ADR-016](decisoes/ADR-016-credencial-publica-de-sandbox-da-pagsmile.md) | Credencial pública de sandbox da Pagsmile | Sugestão da IA, validada em teste real |
| [ADR-017](decisoes/ADR-017-docker-compose-e-ci-com-github-actions.md) | Docker Compose e CI com GitHub Actions | Sugestão da IA |
| [ADR-018](decisoes/ADR-018-nao-guardar-cpf-nem-dados-bancarios.md) | Não guardar CPF nem dados bancários | Sugestão da IA |
| [ADR-019](decisoes/ADR-019-storage-dos-e-books-em-volume-do-docker.md) | Storage dos e-books em volume do Docker | Decisão do Lucas |
| [ADR-020](decisoes/ADR-020-deploy-no-render.md) | Deploy no Render (não executado) | Decisão do Lucas |
| [ADR-021](decisoes/ADR-021-simulacao-de-pagamento-por-variavel-de-ambiente.md) | Simulação de pagamento por variável de ambiente | Sugestão da IA, aprovada pelo Lucas |
| [ADR-022](decisoes/ADR-022-desenvolvimento-inteiro-dentro-do-docker.md) | Desenvolvimento inteiro dentro do Docker | Decisão do Lucas |

## Modelo de ADR

```markdown
# ADR-0NN: título

- **Status:** proposta | aceita | substituída por ADR-0NN
- **Data:** dd/mm/aaaa
- **Origem:** decisão do Lucas | sugestão da IA (ferramenta)

## Contexto
## Decisão
## Alternativas descartadas
## Consequências
```
