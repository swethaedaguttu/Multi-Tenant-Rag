import { Router } from 'express';
import { register, login } from '../controllers/authController';
import { validate } from '../middleware/validate';
import { registerSchema, loginSchema } from '../validators/schemas';

const router = Router();

/**
 * POST /auth/register
 * Create a new user account within an existing tenant.
 */
router.post('/register', validate(registerSchema), register);

/**
 * POST /auth/login
 * Authenticate and receive a JWT.
 */
router.post('/login', validate(loginSchema), login);

export default router;
