import { Router } from 'express';
import { query } from '../controllers/queryController';
import { authenticate, requireTenantAccess } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { querySchema } from '../validators/schemas';

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(requireTenantAccess);

/**
 * POST /tenant/:tenantId/query
 * Submit a natural language query against the tenant's knowledge base.
 *
 * Body: { "query": "What is the refund policy?" }
 *
 * Returns:
 * - answer: string
 * - confidence: HIGH | MEDIUM | LOW | NONE
 * - sources: array of source chunks with similarity scores
 * - guardrailTriggered: boolean
 */
router.post('/', validate(querySchema), query);

export default router;
