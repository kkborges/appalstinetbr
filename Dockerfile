# syntax=docker/dockerfile:1
# Base Debian completa: já traz openssl (o Prisma precisa dele para detectar a plataforma),
# wget (healthcheck) e dispensa instalar pacotes durante o build.
FROM node:22-bookworm AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---- dependências (inclui as de desenvolvimento, necessárias para o build) ----
FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --legacy-peer-deps

# ---- build ----
FROM deps AS build
COPY . .
RUN npm run build \
 && npm prune --omit=dev --legacy-peer-deps \
 && npx prisma generate

# ---- imagem final ----
FROM base AS runner
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/package.json /app/next.config.mjs ./
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node deploy/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
USER node
EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.sh"]
