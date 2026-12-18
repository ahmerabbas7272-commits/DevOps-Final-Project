# syntax=docker/dockerfile:1

# ---- Base: Prisma needs OpenSSL on Alpine ----
FROM node:24-alpine AS base
RUN apk upgrade --no-cache && apk add --no-cache openssl
WORKDIR /app

# ---- All dependencies, for building, testing and migrating ----
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force

FROM deps AS build
COPY tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
RUN npm run build

# ---- Tests (used by docker-compose.test.yml) ----
FROM build AS test
COPY vitest.config.mts ./
COPY tests ./tests
CMD ["npm", "test"]

# ---- One-shot job: apply migrations, then seed an empty database ----
FROM build AS migrate
ENV NODE_ENV=production
USER node
CMD ["sh", "-c", "npx prisma migrate deploy && if [ \"$SEED_DEMO_DATA\" = \"true\" ]; then node dist/prisma/seed.js; fi"]

# ---- API: production dependencies and compiled code only ----
FROM base AS runtime
ENV NODE_ENV=production UPLOAD_DIR=/app/uploads
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/dist/src ./dist/src
RUN mkdir -p uploads && chown node:node uploads
# The API only needs node itself. Package managers would be extra attack surface.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-*
USER node
EXPOSE 5000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-5000}/api/health" || exit 1
CMD ["node", "dist/src/server.js"]
