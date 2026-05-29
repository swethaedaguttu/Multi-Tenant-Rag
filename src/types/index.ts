import { Request } from 'express';

// ─────────────────────────────────────────────
// Auth & JWT
// ─────────────────────────────────────────────

export interface JwtPayload {
  userId: string;
  tenantId: string;
  email: string;
  role: 'ADMIN' | 'MEMBER';
}

// Extends Express Request with authenticated user context
export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}

// ─────────────────────────────────────────────
// API Response shapes
// ─────────────────────────────────────────────

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  total: number;
  page: number;
  limit: number;
}

// ─────────────────────────────────────────────
// RAG Pipeline types
// ─────────────────────────────────────────────

export interface ChunkWithScore {
  id: string;
  documentId: string;
  documentName: string;
  content: string;
  chunkIndex: number;
  similarity: number;
}

export interface RagQueryResult {
  answer: string;
  sources: ChunkWithScore[];
  confidence: ConfidenceLevel;
  averageSimilarity: number;
  guardrailTriggered: boolean;
  guardrailReason?: string;
}

export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

// ─────────────────────────────────────────────
// Document pipeline
// ─────────────────────────────────────────────

export interface TextChunk {
  content: string;
  chunkIndex: number;
  startChar: number;
  endChar: number;
}

export interface EmbeddingResult {
  chunk: TextChunk;
  embedding: number[];
}

// ─────────────────────────────────────────────
// Guardrail types
// ─────────────────────────────────────────────

export type GuardrailCheckResult =
  | { safe: true }
  | { safe: false; reason: string };
