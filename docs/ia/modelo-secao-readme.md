# Modelo da seção "Uso de IA" do README

Copie para o README final e preencha com os fatos de `registro.md`, `erros-da-ia.md` e `node evals/run.js resumo`.

```markdown
## Uso de IA

### Ferramentas
- **Claude (chat):** pesquisa sobre a empresa e os gateways, planejamento da arquitetura e do banco, catálogo de evals.
- **Claude Code:** [como usou de fato]
- [outras]

### Como usei
O projeto segue TDD: para cada funcionalidade, a bateria de testes foi escrita antes da implementação (commits `test:` antes de `feat:`). Código sugerido por IA só entrou quando fez passar testes que já existiam e depois de rodar os evals da área.

### Etapas e trechos assistidos
| Etapa | Trecho | Objetivo | Quanto foi da IA |
|---|---|---|---|
| Pesquisa e planejamento | Guia, arquitetura, modelagem (docs/arquitetura) | Entender a empresa e desenhar o sistema | Sugestões revisadas; decisões em docs/arquitetura/decisoes |
| Testes | ... | Encontrar casos de borda | ... |
| Implementação | ... | ... | ... |

### Decisões minhas
- Integrar os dois gateways com escolha no checkout.
- TDD e evals para validar o código gerado por IA.
- Carrinho, afiliados e hierarquia de usuários com papéis para funcionários.

### Como validei
- Testes automatizados: N testes, cobertura X% em domain e services.
- Evals: X de 74 passaram na primeira sugestão; os demais foram corrigidos e cobertos por testes (evals/results/historico.csv).
- Teste manual nos dois sandboxes.
- Migration e consultas validadas em PostgreSQL 16.

### Erros da IA que corrigi
- [de docs/ia/erros-da-ia.md]

Registro completo: [docs/ia/](docs/ia/).
```
