# Imagem do Estante Pix com dois alvos:
#   dev  -> desenvolvimento (todas as dependências; o código vem montado pelo docker-compose.dev.yml)
#   prod -> avaliador e Render (só dependências de produção, código copiado para dentro da imagem)

FROM node:20-alpine AS base
WORKDIR /app
# A pasta dos e-books pertence ao usuário node: o seed grava nela pelo volume "ebooks" (ADR-019).
# node_modules também já nasce com dono node, para o volume de desenvolvimento aceitar npm install.
RUN mkdir -p storage/private node_modules && chown -R node:node /app

# ---------- desenvolvimento ----------
FROM base AS dev
ENV NODE_ENV=development
USER node
COPY --chown=node:node package*.json ./
# Sem package-lock.json (primeira vez) usa npm install; depois, sempre npm ci.
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
EXPOSE 3000
CMD ["npm", "run", "dev"]

# ---------- dependências de produção ----------
FROM base AS deps
USER node
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev

# ---------- produção ----------
FROM base AS prod
ENV NODE_ENV=production
USER node
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node . .
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://localhost:3000/api/health || exit 1
# Migrations e seed rodam a cada início (os dois podem rodar várias vezes sem duplicar nada).
CMD ["npm", "run", "start:container"]
