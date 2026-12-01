# Registro do uso de IA

O desafio permite IA, mas exige que o README diga **quais ferramentas** foram usadas, **em quais etapas**, **quais trechos** tiveram ajuda, **com qual objetivo** e **como o código foi revisado, validado e testado**. Esta pasta guarda essas evidências enquanto o projeto acontece, para o README ser montado a partir de fatos e não de memória.

| Arquivo | Para quê |
| --- | --- |
| `registro.md` | Diário: uma entrada por sessão de trabalho com IA, em ordem cronológica |
| `erros-da-ia.md` | Erros que a IA cometeu e como foram percebidos e corrigidos (viram evals novos) |
| `prompts.md` | Prompts que funcionaram bem, para reaproveitar e mostrar na entrevista |
| `modelo-secao-readme.md` | Modelo da seção "Uso de IA" do README final |
| `uso_de_ia_e_evals.pdf` | Registro da fase de pesquisa e planejamento (27 a 29/11/2026) e catálogo de evals |

## Como registrar

- **Na hora, não no fim.** Ao terminar uma sessão com IA, adicione uma entrada em `registro.md`. No Claude Code, use `/registrar-ia`.
- **Separe quem decidiu o quê.** Decisão do Lucas, sugestão da IA aceita, sugestão da IA rejeitada. Sugestão que você só leu não é decisão sua.
- **Diga como validou.** Testes que passaram, evals registrados, teste manual no sandbox, revisão linha a linha.
- **Registre os erros da IA** em `erros-da-ia.md`. Isso mostra senso crítico e é ótimo assunto de entrevista.
- **Nunca registre segredos**, tokens, senhas ou dados pessoais.
- Nos commits com ajuda forte de IA, adicione uma linha no corpo: `IA: Claude Code sugeriu X; revisado e testado por mim`.

## Modelo de entrada

```markdown
### AAAA-MM-DD — título curto

- **Ferramenta:** Claude Code (modelo) | Claude (chat) | ChatGPT | Copilot
- **Etapa:** pesquisa | planejamento | testes | implementação | revisão | depuração | documentação
- **Issues:** REQ-07, DEC-05
- **Pedido do Lucas:** ...
- **O que a IA fez:** ... (arquivos)
- **Decisões do Lucas:** aceitou / rejeitou / mudou ...
- **Validação:** testes (`npm test`: N passando), evals (IDs e resultado), teste manual, revisão
- **Erros da IA:** nenhum | descrição (e link para erros-da-ia.md)
- **Commits:** abc1234 test: ..., def5678 feat: ...
```
