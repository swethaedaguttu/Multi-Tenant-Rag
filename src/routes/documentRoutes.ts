import { Router } from 'express';
import { upload, list, remove } from '../controllers/documentController';
import { authenticate, requireTenantAccess } from '../middleware/auth';
import { handleUpload } from '../middleware/upload';
import { validate } from '../middleware/validate';
import { tenantParamSchema, documentParamSchema } from '../validators/schemas';

const router = Router({ mergeParams: true });

// All document routes require authentication + tenant membership
router.use(authenticate);
router.use(requireTenantAccess);

/**
 * POST /tenant/:tenantId/documents
 * Upload a PDF and trigger ingestion pipeline.
 * Content-Type: multipart/form-data  |  field: "file"
 */
router.post(
  '/',
  validate(tenantParamSchema),
  handleUpload,
  upload
);

/**
 * GET /tenant/:tenantId/documents
 * List all documents for the tenant.
 */
router.get('/', validate(tenantParamSchema), list);

/**
 * DELETE /tenant/:tenantId/documents/:documentId
 * Delete a document and its vectors.
 */
router.delete(
  '/:documentId',
  validate(documentParamSchema),
  remove
);

export default router;
