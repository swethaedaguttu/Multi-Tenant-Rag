import fs from 'fs';
import path from 'path';
import pdfParse from 'pdf-parse';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../db/prisma';
import { insertChunkWithEmbedding, deleteChunksByDocument } from '../db/vectorStore';
import { chunkText } from '../utils/chunker';
import { getEmbedding } from '../rag/ollama';
import { AppError } from '../middleware/errorHandler';
import { logger } from '../config/logger';

// ─────────────────────────────────────────────────────────────────────────────
// Local shape interfaces for Prisma return values
// ─────────────────────────────────────────────────────────────────────────────

interface DbDocument {
  id: string;
  tenantId: string;
  fileName: string;
  originalName: string;
  fileSize: number;
  mimeType: string;
  status: string;
  pageCount: number | null;
  chunkCount: number;
  uploadedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

interface DbTenant {
  id: string;
  name: string;
  isActive: boolean;
}

export interface DocumentSummary {
  id: string;
  fileName: string;
  fileSize: number;
  status: string;
  createdAt: Date;
}

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENT INGESTION PIPELINE
// ─────────────────────────────────────────────────────────────────────────────

export async function ingestDocument(params: {
  tenantId: string;
  uploadedBy: string;
  file: Express.Multer.File;
}): Promise<DocumentSummary> {
  const { tenantId, uploadedBy, file } = params;

  // Verify tenant
  const tenant = (await prisma.tenant.findFirst({
    where: { id: tenantId, isActive: true },
  })) as DbTenant | null;
  if (!tenant) throw new AppError('Tenant not found', 404);

  // Create document record in PROCESSING state
  const document = (await prisma.document.create({
    data: {
      tenantId,
      uploadedBy,
      fileName: file.filename,
      originalName: path.basename(file.originalname),
      fileSize: file.size,
      mimeType: file.mimetype,
      status: 'PROCESSING',
    },
  })) as DbDocument;

  logger.info('Document ingestion started', {
    tenantId,
    documentId: document.id,
    fileName: document.originalName,
  });

  // Run ingestion asynchronously — HTTP response returns before processing completes.
  // Production recommendation: replace setImmediate with a BullMQ job queue.
  setImmediate(() => processDocumentAsync(document.id, tenantId, file));

  return {
    id: document.id,
    fileName: document.originalName,
    fileSize: document.fileSize,
    status: document.status,
    createdAt: document.createdAt,
  };
}

/**
 * Async ingestion worker — runs after HTTP response is sent.
 * All failures update document.status = FAILED without crashing the server.
 */
async function processDocumentAsync(
  documentId: string,
  tenantId: string,
  file: Express.Multer.File
): Promise<void> {
  const tempFilePath = file.path;

  try {
    // Parse PDF
    const pdfBuffer = fs.readFileSync(tempFilePath);
    const parsed = await pdfParse(pdfBuffer);

    if (!parsed.text || parsed.text.trim().length === 0) {
      throw new Error('PDF contains no extractable text (may be image-only)');
    }

    // Chunk text
    const chunks = chunkText(parsed.text);
    if (chunks.length === 0) throw new Error('No chunks produced from document');

    logger.info('PDF parsed and chunked', {
      documentId,
      tenantId,
      pages: parsed.numpages,
      chunks: chunks.length,
    });

    // Embed and store each chunk with tenantId
    for (const chunk of chunks) {
      const embedding = await getEmbedding(chunk.content);
      await insertChunkWithEmbedding({
        id: uuidv4(),
        tenantId,   // ← Tenant isolation enforced at every insert
        documentId,
        content: chunk.content,
        chunkIndex: chunk.chunkIndex,
        startChar: chunk.startChar,
        endChar: chunk.endChar,
        embedding,
      });
    }

    // Mark document READY
    await prisma.document.update({
      where: { id: documentId },
      data: { status: 'READY', pageCount: parsed.numpages, chunkCount: chunks.length },
    });

    logger.info('Document ingestion complete', { documentId, tenantId, chunkCount: chunks.length });
  } catch (err) {
    logger.error('Document ingestion failed', {
      documentId,
      tenantId,
      error: err instanceof Error ? err.message : err,
    });
    await prisma.document.update({
      where: { id: documentId },
      data: { status: 'FAILED' },
    });
  } finally {
    try {
      if (fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
    } catch {
      logger.warn('Failed to delete temp file', { path: tempFilePath });
    }
  }
}

/** Returns all documents for a tenant — always scoped to tenantId. */
export async function getDocumentsByTenant(tenantId: string): Promise<DbDocument[]> {
  return prisma.document.findMany({
    where: { tenantId },
    select: {
      id: true,
      originalName: true,
      fileSize: true,
      status: true,
      pageCount: true,
      chunkCount: true,
      uploadedBy: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: 'desc' },
  }) as Promise<DbDocument[]>;
}

/** Deletes a document and its vectors — verifies tenantId ownership first. */
export async function deleteDocument(
  documentId: string,
  tenantId: string
): Promise<void> {
  const document = (await prisma.document.findFirst({
    where: { id: documentId, tenantId },
  })) as DbDocument | null;

  if (!document) throw new AppError('Document not found', 404);

  await deleteChunksByDocument(documentId, tenantId);
  await prisma.document.delete({ where: { id: documentId } });

  logger.info('Document deleted', { documentId, tenantId });
}
