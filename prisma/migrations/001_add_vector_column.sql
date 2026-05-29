-- Migration: Enable pgvector and add vector embedding column
-- Run this AFTER prisma migrate deploy

-- 1. Enable the pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Add the embedding column to document_chunks
--    768 dimensions = nomic-embed-text (Ollama) default
ALTER TABLE document_chunks
  ADD COLUMN IF NOT EXISTS embedding vector(768);

-- 3. Create an IVFFlat index for fast approximate nearest-neighbor search
--    lists=100 is recommended for up to ~1M vectors
--    The index MUST be created AFTER data is inserted for optimal performance
CREATE INDEX IF NOT EXISTS document_chunks_embedding_idx
  ON document_chunks
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- 4. Partial index on tenantId for fast tenant-scoped lookups
CREATE INDEX IF NOT EXISTS document_chunks_tenant_embedding_idx
  ON document_chunks ("tenantId", id);

-- SECURITY NOTE:
-- All vector similarity queries MUST include WHERE "tenantId" = $1
-- This is enforced in the RAG service layer. The index above
-- supports this pattern efficiently.
