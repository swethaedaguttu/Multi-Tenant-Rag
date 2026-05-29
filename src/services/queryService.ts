import { prisma } from '../db/prisma';
import { executeRagQuery } from '../rag/pipeline';
import { AppError } from '../middleware/errorHandler';
import { RagQueryResult } from '../types';

interface DbTenant {
  id: string;
  name: string;
  isActive: boolean;
}

/**
 * Entry point for tenant queries.
 * Validates tenant access, then delegates to the RAG pipeline.
 */
export async function queryTenantKnowledgeBase(params: {
  tenantId: string;
  query: string;
}): Promise<RagQueryResult> {
  const { tenantId, query } = params;

  const tenant = (await prisma.tenant.findFirst({
    where: { id: tenantId, isActive: true },
  })) as DbTenant | null;

  if (!tenant) throw new AppError('Tenant not found or inactive', 404);

  return executeRagQuery({ tenantId, tenantName: tenant.name, query });
}
