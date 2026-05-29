import { prisma } from './prisma';
import { ChunkWithScore } from '../types';
import { logger } from '../config/logger';

// ─────────────────────────────────────────────────────────────────────────────
// CRITICAL SECURITY CONTRACT:
// Every function in this file MUST accept tenantId as a parameter.
// No vector search is ever performed without a tenantId WHERE clause.
// This is the primary enforcement point for tenant isolation.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Inserts a document chunk and its embedding vector into the database.
 * Column names match Prisma migration (camelCase, quoted in PostgreSQL).
 */
export async function insertChunkWithEmbedding(params: {
  id: string;
  tenantId: string;
  documentId: string;
  content: string;
  chunkIndex: number;
  startChar: number;
  endChar: number;
  embedding: number[];
}): Promise<void> {
  const embeddingLiteral = `[${params.embedding.join(',')}]`;

  await prisma.$executeRaw`
    INSERT INTO document_chunks (
      id, "tenantId", "documentId", content,
      "chunkIndex", "startChar", "endChar",
      "embedding", "createdAt"
    )
    VALUES (
      ${params.id},
      ${params.tenantId},
      ${params.documentId},
      ${params.content},
      ${params.chunkIndex},
      ${params.startChar},
      ${params.endChar},
      ${embeddingLiteral}::vector,
      NOW()
    )
  `;
}

interface SimilarityRow {
  id: string;
  documentId: string;
  originalName: string;
  content: string;
  chunkIndex: number;
  similarity: number;
}

/**
 * Similarity search — ALWAYS filtered by tenantId.
 * Uses cosine distance (<=>); lower distance = higher similarity.
 * Similarity = 1 - cosine_distance.
 */
export async function similaritySearch(params: {
  tenantId: string;
  queryEmbedding: number[];
  topK: number;
  similarityThreshold: number;
}): Promise<ChunkWithScore[]> {
  const { tenantId, queryEmbedding, topK, similarityThreshold } = params;
  const embeddingLiteral = `[${queryEmbedding.join(',')}]`;

  const rows = (await prisma.$queryRaw`
    SELECT
      dc.id,
      dc."documentId",
      d."originalName",
      dc.content,
      dc."chunkIndex",
      (1 - (dc."embedding" <=> ${embeddingLiteral}::vector))::float AS similarity
    FROM document_chunks dc
    JOIN documents d ON d.id = dc."documentId"
    WHERE
      dc."tenantId" = ${tenantId}
      AND d."tenantId" = ${tenantId}
      AND dc."embedding" IS NOT NULL
      AND (1 - (dc."embedding" <=> ${embeddingLiteral}::vector)) >= ${similarityThreshold}
    ORDER BY dc."embedding" <=> ${embeddingLiteral}::vector
    LIMIT ${topK}
  `) as SimilarityRow[];

  logger.debug('Vector search executed', {
    tenantId,
    topK,
    threshold: similarityThreshold,
    resultsFound: rows.length,
  });

  return rows.map((row) => ({
    id: row.id,
    documentId: row.documentId,
    documentName: row.originalName,
    content: row.content,
    chunkIndex: row.chunkIndex,
    similarity: Number(row.similarity),
  }));
}

/**
 * Deletes all chunks for a given document within a tenant.
 */
export async function deleteChunksByDocument(
  documentId: string,
  tenantId: string
): Promise<void> {
  await prisma.$executeRaw`
    DELETE FROM document_chunks
    WHERE "documentId" = ${documentId}
      AND "tenantId" = ${tenantId}
  `;
}

/**
 * Returns chunk count for a specific tenant — used for diagnostics.
 */
export async function getChunkCountForTenant(tenantId: string): Promise<number> {
  const result = (await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM document_chunks
    WHERE "tenantId" = ${tenantId}
  `) as Array<{ count: number }>;

  return Number(result[0]?.count ?? 0);
}
