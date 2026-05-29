import { Request, Response, NextFunction } from 'express';
import { queryTenantKnowledgeBase } from '../services/queryService';
import { sendSuccess } from '../utils/response';

export async function query(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tenantId } = req.params;
    const { query: userQuery } = req.body as { query: string };

    const result = await queryTenantKnowledgeBase({
      tenantId: tenantId as string,
      query: userQuery,
    });

    sendSuccess(res, {
      answer: result.answer,
      confidence: result.confidence,
      averageSimilarity: Number(result.averageSimilarity.toFixed(4)),
      guardrailTriggered: result.guardrailTriggered,
      guardrailReason: result.guardrailReason ?? null,
      sources: result.sources.map((s) => ({
        documentId: s.documentId,
        documentName: s.documentName,
        chunkIndex: s.chunkIndex,
        similarity: Number(s.similarity.toFixed(4)),
        excerpt: s.content.slice(0, 200) + (s.content.length > 200 ? '...' : ''),
      })),
    });
  } catch (err) {
    next(err);
  }
}
