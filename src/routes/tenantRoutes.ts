import { Router } from 'express';
import { create, getById } from '../controllers/tenantController';
import { validate } from '../middleware/validate';
import { createTenantSchema } from '../validators/schemas';

const router = Router();

/**
 * POST /tenant
 * Create a new tenant (organization onboarding).
 * Public endpoint — no auth required to bootstrap.
 */
router.post('/', validate(createTenantSchema), create);

/**
 * GET /tenant/:id
 * Retrieve tenant details by UUID.
 */
router.get('/:id', getById);

export default router;
