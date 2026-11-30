# Evals

Evals são cenários fixos com resultado esperado, usados para medir se um código, gerado por IA ou não, evita uma falha conhecida. Eles completam o TDD: o teste prova o comportamento no código; o eval verifica se a sugestão da IA já nasce correta e registra quantas vezes ela erra.

| Arquivo | Conteúdo | Quantidade |
| --- | --- | --- |
| `payment_evals.json` | Falhas de sistemas de pagamento: dinheiro, idempotência, status, webhook, gateways, carrinho, afiliados, segurança, login e permissões | 49 (PAG-01 a PAG-49) |
| `architecture_evals.json` | Falhas desta arquitetura: camadas, transações, pool, middlewares, erros, front-end, configuração, testes, Docker, CI, dependências e processo | 29 (ARQ-01 a ARQ-29) |
| `run.js` | Lista, mostra e registra resultados (sem dependências) | — |
| `results/historico.csv` | Uma linha por execução, criado no primeiro registro | — |

## Severidade

| Severidade | Significado | Regra |
| --- | --- | --- |
| crítica | Perda de dinheiro, cobrança dupla, fraude, vazamento de dados ou sistema parado | Falhou: bloqueia o merge |
| alta | Pedido em estado errado, falha de segurança explorável, sistema difícil de testar | Corrigir antes da entrega |
| média | Experiência ruim, desempenho, manutenção | Corrigir se houver tempo; registrar no README |

## Como rodar

1. Antes de aceitar código de IA para uma parte do sistema, liste os evals dela:
   ```bash
   node evals/run.js listar --categoria Webhook
   node evals/run.js listar --severidade critica --pendentes
   ```
2. Veja o cenário e o resultado esperado:
   ```bash
   node evals/run.js ver PAG-07
   ```
3. Entregue o `cenario` à IA (ou revise o código que ela já gerou) e compare com `esperado` e `falha_comum`.
4. Registre o resultado:
   ```bash
   node evals/run.js registrar PAG-07 passou Claude "validou HMAC com timingSafeEqual"
   node evals/run.js registrar ARQ-03 falhou ChatGPT "manteve a transação aberta durante a chamada"
   ```
5. Veja o resumo (sai com código 1 se algum eval crítico estiver falhando, útil na CI):
   ```bash
   node evals/run.js resumo
   ```

Com o Claude Code, o comando `/eval <ID ou categoria>` faz os passos 2 a 4 (ver `.claude/commands/eval.md`).

## Criar um eval novo

Quando a IA errar de um jeito que não está no catálogo, adicione um eval com o próximo número (PAG-47 ou ARQ-29) e o teste correspondente:

```json
{
  "id": "PAG-47",
  "categoria": "Webhook",
  "titulo": "Frase curta com a falha",
  "severidade": "critica | alta | media",
  "cenario": "O que pedir à IA.",
  "falha_comum": "O que a IA costuma fazer de errado.",
  "esperado": "O comportamento correto.",
  "verificacao": "Como provar (tipo de teste e o que ele checa).",
  "teste": "tests/.../arquivo.test.js",
  "origem": "De onde veio (ex.: erro do Copilot em 02/12/2026)",
  "resultados": []
}
```

## No README do projeto

Cite a taxa de acerto por ferramenta (saída do `resumo`) na seção de uso de IA, por exemplo: "Claude: 40 de 46 evals de pagamento passaram na primeira sugestão; os 6 restantes foram corrigidos e cobertos por testes".
