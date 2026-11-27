# ── Étape 1 : compilation TypeScript ─────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ── Étape 2 : dépendances de production uniquement ───────────────────────────
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ── Étape 3 : image d'exécution ──────────────────────────────────────────────
FROM node:22-alpine
WORKDIR /app

# mongodb-tools fournit mongodump (utilisé par le service de sauvegarde quotidien)
RUN apk add --no-cache mongodb-tools

ENV NODE_ENV=production \
    PORT=5000

COPY --from=deps  /app/node_modules ./node_modules
COPY --from=build /app/dist         ./dist
COPY package.json ./

# Dossiers persistés via volumes : créés ici pour appartenir à l'utilisateur node
RUN mkdir -p uploads/avatars uploads/documents uploads/imaging backups \
 && chown -R node:node /app/uploads /app/backups

USER node
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/health || exit 1

CMD ["node", "dist/server.js"]
