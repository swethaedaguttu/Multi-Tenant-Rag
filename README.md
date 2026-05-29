# Multi-Tenant RAG Backend

[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-5.x-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Ollama](https://img.shields.io/badge/Ollama-self--hosted-000000?logo=ollama&logoColor=white)](https://ollama.com/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![License](https://img.shields.io/badge/License-Open%20Source-green.svg)](LICENSE)

Production-grade **Retrieval-Augmented Generation (RAG)** API for multi-tenant knowledge bases. Organizations upload PDFs, query private document context, and receive grounded answers via **self-hosted Ollama** inference—no external AI API keys required.

---

## Features

- **Multi-tenant isolation** — JWT route guards, Prisma `tenantId` filtering, and tenant-scoped pgvector search
- **Self-hosted AI** — Ollama `phi3:mini` (generation) and `nomic-embed-text` (768-dim embeddings)
- **Document ingestion** — PDF upload, chunking, embedding, and async processing pipeline
- **RAG with guardrails** — Prompt-injection detection, confidence scoring, and safe fallbacks
- **pgvector retrieval** — Cosine similarity search with configurable threshold (tuned for local embeddings)
- **Production patterns** — Zod validation, Winston logging, rate limiting, Helmet, bcrypt + JWT auth
- **Docker-ready** — PostgreSQL + pgvector via Compose; backend reaches host Ollama from containers
- **Test coverage** — Jest unit and integration tests (Ollama mocked in API tests)

---

## Screenshots

| Document upload (Postman) | RAG query (Postman) |
|:--------------------------|:--------------------|
| `POST /tenant/:tenantId/documents` → **201 Created**, status `PROCESSING` | `POST /tenant/:tenantId/query` → **200 OK**, retrieval + confidence metadata |
| ![Postman document upload](docs/screenshots/postman-upload.png) | ![Postman query response](docs/screenshots/postman-query.png) |

---

## Quick Start

**Prerequisites:** Node.js 20+, Docker, [Ollama](https://ollama.com/) with models pulled:

```bash
ollama pull phi3:mini
ollama pull nomic-embed-text
```

```bash
git clone <repo-url>
cd rag-backend
npm install
cp .env.example .env
docker compose up -d postgres
npx prisma migrate deploy
npx prisma generate
npm run dev
curl http://localhost:3000/health
```

**Full stack (API + DB in Docker):**

```bash
docker compose up --build
```

> Local `npm run dev` uses `localhost:5433` for Postgres and `127.0.0.1:11434` for Ollama. The Docker backend overrides URLs automatically (see [Environment variables](#environment-variables)).

---

## Table of Contents

- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Ollama setup](#ollama-setup)
- [Detailed setup](#detailed-setup)
- [Environment variables](#environment-variables)
- [API reference](#api-reference)
- [Multi-tenant isolation](#multi-tenant-isolation)
- [Guardrails](#guardrails)
- [RAG pipeline](#rag-pipeline)
- [Security](#security)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Tech stack](#tech-stack)

---

## Architecture

```
                    ┌─────────────────────┐
                    │   Client (HTTP)     │
                    └──────────┬──────────┘
                               │
                    ┌──────────▼──────────┐
                    │   Express API       │
                    │  Auth · Validate    │
                    └──────────┬──────────┘
              ┌────────────────┼────────────────┐
              │                │                │
     ┌────────▼────────┐  ┌──────▼──────┐  ┌──────▼──────┐
     │ Auth (JWT)      │  │ Documents   │  │ RAG Query   │
     │ bcrypt          │  │ PDF ingest  │  │ Pipeline    │
     └─────────────────┘  └──────┬──────┘  └──────┬──────┘
                                   │                │
                          ┌────────▼────────────────▼────────┐
                          │         RAG Pipeline               │
                          │  1. Injection check                │
                          │  2. Ollama embed (tenant-scoped)   │
                          │  3. pgvector similarity search     │
                          │  4. Confidence assessment          │
                          │  5. Ollama generate                │
                          └────────┬────────────────┬──────────┘
                                   │                │
                    ┌──────────────▼───┐    ┌───────▼────────────┐
                    │ PostgreSQL 16    │    │ Ollama (self-hosted)│
                    │ + pgvector       │    │ phi3:mini           │
                    │ tenants · chunks │    │ nomic-embed-text    │
                    └──────────────────┘    └────────────────────┘
```

| Component | Responsibility |
|-----------|----------------|
| **Express** | Routing, middleware, controllers |
| **Prisma** | Relational data (tenants, users, documents) |
| **pgvector** | 768-dimensional chunk embeddings, IVFFlat index |
| **Ollama** | Local embeddings (`/api/embeddings`) and generation (`/api/generate`) |
| **vectorStore.ts** | Single source of truth for all tenant-scoped vector SQL |

---

## Project structure

```
src/
├── app.ts                 # Express app (middleware, routes)
├── server.ts              # Bootstrap + graceful shutdown
├── config/                # env.ts (Zod), logger.ts (Winston)
├── controllers/           # HTTP handlers
├── db/
│   ├── prisma.ts          # Prisma client singleton
│   └── vectorStore.ts     # pgvector raw SQL (always tenant-scoped)
├── middleware/            # auth, upload, validate, errors
├── rag/
│   ├── ollama.ts          # Ollama client (embed + generate)
│   ├── guardrails.ts      # Injection detection, confidence
│   └── pipeline.ts        # End-to-end RAG orchestration
├── services/              # Business logic
├── routes/ · validators/ · utils/ · types/
└── tests/                 # api, chunker, guardrails
```

---

## Ollama setup

Install [Ollama](https://ollama.com/), pull models, and verify:

```bash
ollama pull phi3:mini
ollama pull nomic-embed-text
curl http://127.0.0.1:11434/api/tags
```

| Model | Role | Ollama endpoint |
|-------|------|-----------------|
| `nomic-embed-text` | Embeddings (768 dimensions) | `POST /api/embeddings` |
| `phi3:mini` | Answer generation | `POST /api/generate` |

---

## Detailed setup

### Prerequisites

- Node.js 20+
- Docker and Docker Compose
- Ollama running on the host

### 1. Install dependencies

```bash
git clone <repo-url>
cd rag-backend
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Example `.env` for **local development** (`npm run dev`):

```env
DATABASE_URL=postgresql://raguser:ragpassword@localhost:5433/ragdb?schema=public
JWT_SECRET=your-min-32-character-secret-here
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=phi3:mini
OLLAMA_EMBED_MODEL=nomic-embed-text
```

No cloud AI API keys are required.

### 3. Start PostgreSQL (Docker)

```bash
docker compose up -d postgres
npx prisma migrate deploy
npx prisma generate
```

### 4. Run the API

**Local development:**

```bash
npm run dev
```

**Full stack in Docker:**

```bash
docker compose up --build
```

The Docker backend uses `OLLAMA_BASE_URL=http://host.docker.internal:11434` to reach Ollama on the host. Start Ollama before running queries.

### 5. Verify

```bash
curl http://localhost:3000/health
```

---

## Environment variables

| Variable | Description | Default |
|:---------|:------------|:--------|
| `PORT` | HTTP port | `3000` |
| `DATABASE_URL` | PostgreSQL connection string | — |
| `JWT_SECRET` | JWT signing secret (min. 32 characters) | — |
| `JWT_EXPIRES_IN` | Token expiry | `7d` |
| `OLLAMA_BASE_URL` | Ollama API base URL | `http://127.0.0.1:11434` |
| `OLLAMA_MODEL` | Generation model | `phi3:mini` |
| `OLLAMA_EMBED_MODEL` | Embedding model | `nomic-embed-text` |
| `RAG_CHUNK_SIZE` | Characters per chunk | `500` |
| `RAG_CHUNK_OVERLAP` | Chunk overlap | `50` |
| `RAG_TOP_K` | Chunks retrieved per query | `5` |
| `RAG_SIMILARITY_THRESHOLD` | Minimum cosine similarity | `0.45` |
| `MAX_FILE_SIZE_MB` | Max PDF upload size | `10` |

### Docker vs local URLs

| Run mode | `DATABASE_URL` | `OLLAMA_BASE_URL` |
|:---------|:---------------|:------------------|
| `npm run dev` (host) | `@localhost:5433` | `http://127.0.0.1:11434` |
| `docker compose` (backend) | `@postgres:5432` (in compose) | `http://host.docker.internal:11434` (in compose) |

> **Similarity threshold:** Local Ollama embeddings often score lower than cloud APIs. The default `0.45` is tuned for `nomic-embed-text`. Increase if you see irrelevant matches; decrease if you get `no_relevant_documents`.

---

## API reference

### Authentication

| Method | Endpoint | Body | Response |
|:-------|:---------|:-----|:---------|
| `POST` | `/auth/register` | `{ email, password, name, tenantId }` | JWT token |
| `POST` | `/auth/login` | `{ email, password }` | JWT token |

Protected routes require:

```http
Authorization: Bearer <token>
```

### Tenants

| Method | Endpoint | Description |
|:-------|:---------|:------------|
| `POST` | `/tenant` | Create tenant `{ name, slug, description? }` |
| `GET` | `/tenant/:id` | Tenant details and counts |

### Documents

Requires authentication and tenant membership.

| Method | Endpoint | Description |
|:-------|:---------|:------------|
| `POST` | `/tenant/:tenantId/documents` | Upload PDF (`multipart/form-data`, field `file`, max 10 MB) |
| `GET` | `/tenant/:tenantId/documents` | List tenant documents |
| `DELETE` | `/tenant/:tenantId/documents/:documentId` | Delete document and embeddings |

**Ingestion pipeline**

1. Extract text with `pdf-parse`
2. Chunk with configurable size and overlap
3. Embed each chunk via Ollama `nomic-embed-text`
4. Store vectors in PostgreSQL with `tenantId` on every row

### Query

| Method | Endpoint | Body |
|:-------|:---------|:-----|
| `POST` | `/tenant/:tenantId/query` | `{ "query": "What is the refund policy?" }` |

**Example response**

```json
{
  "success": true,
  "data": {
    "answer": "According to the uploaded policy...",
    "confidence": "HIGH",
    "averageSimilarity": 0.62,
    "guardrailTriggered": false,
    "guardrailReason": null,
    "sources": [
      {
        "documentId": "...",
        "documentName": "policy.pdf",
        "chunkIndex": 3,
        "similarity": 0.66,
        "excerpt": "Customers may request a full refund within 30 days..."
      }
    ]
  }
}
```

**Ollama unavailable**

```json
{
  "answer": "LLM service unavailable. Please ensure Ollama is running.",
  "guardrailReason": "llm_unavailable"
}
```

### Health

| Method | Endpoint | Description |
|:-------|:---------|:------------|
| `GET` | `/health` | Service and database connectivity |

---

## Multi-tenant isolation

Isolation is enforced at **three independent layers**:

### Layer 1 — JWT and route guard

Every `/tenant/:tenantId/*` request verifies the JWT `tenantId` matches the URL parameter. Mismatches return **403** before any database access.

### Layer 2 — Database filtering

All Prisma queries include `where: { tenantId }`. Cross-tenant reads are not possible at the ORM layer.

### Layer 3 — pgvector search

Every similarity query filters by `"tenantId"`. Example from `vectorStore.ts`:

```sql
SELECT
  dc.id,
  dc."documentId",
  dc.content,
  (1 - (dc."embedding" <=> $1::vector))::float AS similarity
FROM document_chunks dc
WHERE dc."tenantId" = $2
  AND dc."embedding" IS NOT NULL
ORDER BY dc."embedding" <=> $1::vector
LIMIT 5;
```

`vectorStore.ts` is the **single source of truth** for vector operations.

---

## Guardrails

| # | Control | Behavior |
|:-:|:--------|:---------|
| 1 | **Prompt injection detection** | Regex scan before Ollama calls; blocked queries return a safe fallback |
| 2 | **System prompt hardening** | Model instructed to use context only and never reveal system instructions |
| 3 | **Confidence thresholding** | Similarity bands drive HIGH / MEDIUM / LOW / NONE (see table below) |
| 4 | **Out-of-scope fallback** | No relevant chunks → documented safe message |
| 5 | **Input validation** | Zod schemas; queries limited to 3–1000 characters |

**Confidence bands** (tuned for self-hosted Ollama embeddings)

| Top similarity | Average similarity | Confidence | Behavior |
|:---------------|:-------------------|:-----------|:---------|
| ≥ 0.72 | ≥ 0.62 | HIGH | Answer generated |
| ≥ 0.58 | ≥ 0.48 | MEDIUM | Answer generated |
| ≥ threshold (default 0.45) | — | LOW | Answer generated |
| Below threshold | — | NONE | Safe fallback returned |

Out-of-scope message:

> I can only answer based on your uploaded documents. No relevant information was found for your question.

---

## RAG pipeline

```
User query
    │
    ▼
[1] Prompt injection check ──blocked──► safe fallback
    │
    ▼
[2] Query embedding (Ollama nomic-embed-text, 768-dim)
    │   POST /api/embeddings
    ▼
[3] pgvector cosine search (tenant-scoped, threshold filter)
    │
    ▼
[4] Confidence assessment (HIGH / MEDIUM / LOW / NONE)
    │   NONE ──► safe fallback
    ▼
[5] Build numbered context from sources
    │
    ▼
[6] Generate answer (Ollama phi3:mini, hardened prompt)
    │   POST /api/generate  (stream: false)
    ▼
[7] Return answer, sources, confidence metadata
```

---

## Security

| Area | Implementation |
|:-----|:---------------|
| Passwords | bcrypt (12 salt rounds) |
| Authentication | JWT (HS256) |
| Rate limiting | 100 req / 15 min global; 10 req / 15 min on auth routes |
| HTTP headers | Helmet |
| SQL | Parameterized tenant IDs in raw queries |
| File upload | MIME and extension validation; temp file cleanup |
| AI privacy | Self-hosted Ollama — no external cloud LLM API calls |
| Configuration | Zod-validated env; fail-fast on startup |

---

## Testing

```bash
npm test
npm run test:watch
```

| Suite | Coverage |
|:------|:---------|
| `guardrails.test.ts` | Injection patterns, confidence scoring |
| `chunker.test.ts` | Text chunking with overlap |
| `api.test.ts` | Tenant isolation, validation (Ollama mocked) |

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|:--------|:-------------|:----|
| `LLM service unavailable` | Ollama not running | Start Ollama; `ollama pull phi3:mini` and `ollama pull nomic-embed-text` |
| Docker cannot reach Ollama | Wrong base URL in container | Use `host.docker.internal:11434` (set in `docker-compose.yml`) |
| `no_relevant_documents` | Threshold too high or off-topic query | Lower `RAG_SIMILARITY_THRESHOLD`; ask about uploaded PDF content |
| `EADDRINUSE` on port 3000 | Docker backend already running | `docker stop rag_backend` before `npm run dev` |
| DB connection failed (local) | Postgres container stopped | `docker compose up -d postgres`; use port **5433** in `.env` |
| Ingestion `FAILED` | Ollama down during upload | Re-upload after Ollama is healthy |

---

## Roadmap

| Feature | Description |
|:--------|:------------|
| Async job queue | BullMQ / Redis for ingestion (currently `setImmediate`) |
| Hybrid search | BM25 + pgvector |
| Streaming | SSE for Ollama responses |
| Ollama in Docker | Optional sidecar service |
| Re-ranking | Cross-encoder on retrieved chunks |
| Audit logging | Persistent per-tenant query logs |

---

## Tech stack

| Layer | Technology |
|:------|:-----------|
| Runtime | Node.js 20 |
| Language | TypeScript (strict) |
| Framework | Express.js |
| ORM | Prisma |
| Database | PostgreSQL 16 |
| Vector search | pgvector (IVFFlat) |
| LLM | Ollama — `phi3:mini` |
| Embeddings | Ollama — `nomic-embed-text` (768-dim) |
| Auth | JWT + bcrypt |
| Validation | Zod |
| Logging | Winston |
| Testing | Jest + Supertest |
| Containers | Docker Compose |

---

## License

Open source — add a `LICENSE` file before public distribution.
