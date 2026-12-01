# ADR-021: Simulação de pagamento por variável de ambiente

- **Status:** aceita
- **Data:** 30/11/2026
- **Origem:** Sugestão da IA, aprovada pelo Lucas

## Contexto

O gateway Juntos Se Faz é um staging que não envia webhooks: o pagamento só é aprovado pelo botão "Simular pagamento", que chama `POST /payments/:id/approve`. A regra anterior desligava esse botão com `NODE_ENV=production`. No deploy do Render (ADR-020), o app roda em produção, então nenhum pedido feito com o Juntos Se Faz seria pago no link público.

## Decisão

A rota de simulação só existe quando `PAYMENT_SIMULATION_ENABLED=true`. O padrão é `false`, e a decisão vem só dessa variável, nunca do `NODE_ENV`.

- **Num deploy público (planejado no Render, não executado):** ficaria `true`, e a página do Pix avisa "Ambiente de testes: nenhum dinheiro real".
- **Escopo da simulação:** só pagamentos do gateway Juntos Se Faz, só pedidos do próprio usuário, com CSRF.
- **Leitura da variável:** a configuração aceita só `'true'` ou `'false'`. `z.coerce.boolean()` transformaria o texto `'false'` em `true`.

## Alternativas descartadas

- **Manter a regra pelo `NODE_ENV`:** o deploy não conseguiria concluir uma compra.
- **Rodar o Render com `NODE_ENV=development`:** perderia o cookie `secure`, a ocultação de stack trace e as outras proteções de produção.

## Consequências

O avaliador consegue comprar e baixar um e-book no link público, e o app continua com as proteções de produção. A variável nunca deve ser ligada com um gateway de produção. O eval PAG-29 (crítico) cobre os dois estados da variável.
