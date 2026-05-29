# ─────────────────────────────────────────────
# Stage 1: Base — shared dependencies
# ─────────────────────────────────────────────
FROM node:20-bookworm-slim AS base

WORKDIR /app

# Prisma engines require OpenSSL at runtime.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
COPY prisma ./prisma/

# ─────────────────────────────────────────────
# Stage 2: Development
# ─────────────────────────────────────────────
FROM base AS development

RUN npm ci

COPY . .

RUN npx prisma generate

EXPOSE 3000

CMD ["npx", "ts-node-dev", "--respawn", "--transpile-only", "src/server.ts"]

# ─────────────────────────────────────────────
# Stage 3: Builder — compile TypeScript
# ─────────────────────────────────────────────
FROM base AS builder

RUN npm ci

COPY . .

RUN npx prisma generate && npm run build

# ─────────────────────────────────────────────
# Stage 4: Production — minimal image
# ─────────────────────────────────────────────
FROM node:20-bookworm-slim AS production

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

# Only production dependencies
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy compiled output and generated Prisma client
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY prisma ./prisma

RUN mkdir -p ./tmp

# Non-root user for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1

CMD ["node", "dist/server.js"]
