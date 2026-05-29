import { similaritySearch } from '../db/vectorStore';
import { getEmbedding, generateAnswer, OllamaUnavailableError } from './ollama';
import {
  detectPromptInjection,
  assessConfidence,
  buildSystemPrompt,
  FALLBACK_RESPONSES,
} from './guardrails';
import { RagQueryResult, ChunkWithScore, ConfidenceLevel } from '../types';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { OLLAMA_UNAVAILABLE_MESSAGE } from './ollama';

/**
 * Executes the full RAG pipeline for a tenant query.
 *
 * Pipeline steps:
 * 1. Guardrail: check for prompt injection
 * 2. Embed the query
 * 3. Vector search (tenant-scoped, similarity-filtered)
 * 4. Assess retrieval confidence
 * 5. Guard: fallback if no reliable context found
 * 6. Build context string
 * 7. Generate answer with Ollama
 * 8. Return structured result with sources + metadata
 */
export async function executeRagQuery(params: {
  tenantId: string;
  tenantName: string;
  query: string;
}): Promise<RagQueryResult> {
  const { tenantId, tenantName, query } = params;

  // ── Step 1: Prompt injection check ────────────────────────────────────────
  const injectionCheck = detectPromptInjection(query);
  if (!injectionCheck.safe) {
    logger.warn('Query blocked by guardrail: prompt injection', { tenantId });
    return {
      answer: FALLBACK_RESPONSES.promptInjection,
      sources: [],
      confidence: 'NONE',
      averageSimilarity: 0,
      guardrailTriggered: true,
      guardrailReason: 'prompt_injection',
    };
  }

  // ── Step 2: Generate query embedding ──────────────────────────────────────
  logger.debug('Generating query embedding', { tenantId, queryLength: query.length });
  let queryEmbedding: number[];
  try {
    queryEmbedding = await getEmbedding(query);
  } catch (err) {
    if (err instanceof OllamaUnavailableError) {
      return ollamaUnavailableResult();
    }
    throw err;
  }

  // ── Step 3: Tenant-scoped vector search ───────────────────────────────────
  // CRITICAL: tenantId is always passed here. The vectorStore enforces isolation.
  const chunks = await similaritySearch({
    tenantId,
    queryEmbedding,
    topK: config.RAG_TOP_K,
    similarityThreshold: config.RAG_SIMILARITY_THRESHOLD,
  });

  logger.debug('Vector search complete', {
    tenantId,
    chunksFound: chunks.length,
    topScore: chunks[0]?.similarity ?? 0,
  });

  // ── Step 4: Assess confidence ──────────────────────────────────────────────
  const { level: confidence, averageSimilarity } = assessConfidence(chunks);

  // ── Step 5: Fallback if confidence too low ────────────────────────────────
  if (confidence === 'NONE') {
    logger.info('Query returned no confident results', { tenantId, averageSimilarity });
    return {
      answer: FALLBACK_RESPONSES.noRelevantDocuments,
      sources: [],
      confidence: 'NONE',
      averageSimilarity,
      guardrailTriggered: true,
      guardrailReason: 'no_relevant_documents',
    };
  }

  // ── Step 6: Build context for LLM ─────────────────────────────────────────
  const context = buildContext(chunks);
  const systemPrompt = buildSystemPrompt(tenantName);

  // ── Step 7: Generate answer ────────────────────────────────────────────────
  const prompt = `${systemPrompt}

---
CONTEXT FROM YOUR KNOWLEDGE BASE:
${context}
---

USER QUESTION: ${query}

ANSWER:`;

  logger.debug('Sending context to Ollama', { tenantId, contextLength: context.length });
  let answer: string;
  try {
    answer = await generateAnswer(prompt);
  } catch (err) {
    if (err instanceof OllamaUnavailableError) {
      return ollamaUnavailableResult(chunks, confidence, averageSimilarity);
    }
    throw err;
  }

  // ── Step 8: Return structured result ──────────────────────────────────────
  return {
    answer,
    sources: chunks,
    confidence,
    averageSimilarity,
    guardrailTriggered: false,
  };
}

/**
 * Formats retrieved chunks into a numbered context block for the LLM.
 * Each chunk is annotated with its source document for citation.
 */
function ollamaUnavailableResult(
  sources: ChunkWithScore[] = [],
  confidence: ConfidenceLevel = 'NONE',
  averageSimilarity = 0
): RagQueryResult {
  return {
    answer: OLLAMA_UNAVAILABLE_MESSAGE,
    sources,
    confidence,
    averageSimilarity,
    guardrailTriggered: true,
    guardrailReason: 'llm_unavailable',
  };
}

function buildContext(chunks: ChunkWithScore[]): string {
  return chunks
    .map(
      (chunk, i) =>
        `[Source ${i + 1}: "${chunk.documentName}", chunk ${chunk.chunkIndex}]\n${chunk.content}`
    )
    .join('\n\n---\n\n');
}
