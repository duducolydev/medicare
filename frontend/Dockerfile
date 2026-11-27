# ── Étape 1 : build Vite ─────────────────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# Variables VITE_* injectées au moment du build (elles sont figées dans le bundle)
ARG VITE_JITSI_DOMAIN=8x8.vc
ARG VITE_JAAS_APP_ID=
# "/" = même origine : nginx relaie /socket.io vers le backend
ARG VITE_SOCKET_URL=/
ENV VITE_JITSI_DOMAIN=$VITE_JITSI_DOMAIN \
    VITE_JAAS_APP_ID=$VITE_JAAS_APP_ID \
    VITE_SOCKET_URL=$VITE_SOCKET_URL

COPY . .
RUN npm run build

# ── Étape 2 : service statique + reverse proxy ───────────────────────────────
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
