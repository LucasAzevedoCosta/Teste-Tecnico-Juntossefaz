# Prompts que funcionaram

Prompts que fazem a IA revisar e explicar em vez de escrever tudo sozinha. Bons para mostrar na entrevista.

## Revisão e explicação

- "Aqui está meu PaymentService. Que casos de borda eu não tratei? Não reescreva o código, só liste."
- "Explique linha a linha como esta verificação HMAC funciona e por que ela usa o corpo bruto."
- "Revise esta rota procurando falhas de segurança: IDOR, validação, XSS, SQL injection, CSRF."
- "Este erro aparece ao subir o docker compose: [erro]. Qual a causa provável? Explique antes de sugerir correção."

## TDD

- "A partir destes critérios de aceite e dos evals PAG-05, PAG-06 e PAG-35, liste os testes que devo escrever antes de implementar a aprovação de pagamento. Só a lista."
- "Escreva os testes (Jest) para essa lista. Eles devem falhar agora, porque a implementação ainda não existe."
- "Implemente o mínimo para estes testes passarem, respeitando as camadas do CLAUDE.md."

## Evals

- "Avalie este código contra o eval PAG-07 (cenário, falha comum, esperado). Responda passou ou falhou, com arquivo e linha."

## Pesquisa (fase de planejamento)

- "Faça uma varredura completa sobre a empresa para eu fazer o desafio técnico o mais parecido possível com ela."
- "Dê uma olhada no gateway de pagamento em si, como ele foi construído, para eu ter o que falar na entrevista técnica."
