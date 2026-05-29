import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/jwt';
import { sendUnauthorized } from '../utils/response';
import { AuthenticatedRequest } from '../types';
import { logger } from '../config/logger';

/**
 * Extracts and verifies JWT from the Authorization header.
 * Attaches decoded user payload to req.user.
 *
 * Security considerations:
 * - Token is verified with issuer/audience claims (prevents token reuse across services)
 * - Expired tokens are explicitly rejected
 * - Any tampered token signature will fail verification
 */
export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers['authorization'];

  if (!authHeader?.startsWith('Bearer ')) {
    sendUnauthorized(res, 'Authorization header missing or malformed');
    return;
  }

  const token = authHeader.slice(7);

  try {
    const payload = verifyToken(token);
    (req as AuthenticatedRequest).user = payload;
    next();
  } catch (err) {
    logger.debug('JWT verification failed', { error: err });
    sendUnauthorized(res, 'Invalid or expired token');
  }
}

/**
 * Enforces that the authenticated user belongs to the requested tenant.
 * Must be used AFTER authenticate().
 *
 * This is the second layer of tenant isolation after database-level filtering.
 * Even if a valid token exists, the user cannot access another tenant's routes.
 */
export function requireTenantAccess(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const user = (req as AuthenticatedRequest).user;
  const { tenantId } = req.params;

  if (!tenantId) {
    sendUnauthorized(res, 'Tenant ID not specified');
    return;
  }

  if (user.tenantId !== tenantId) {
    logger.warn('Cross-tenant access attempt blocked', {
      userId: user.userId,
      userTenantId: user.tenantId,
      requestedTenantId: tenantId,
    });
    // Return 403 (not 404) so legitimate tenants know the route exists
    // but unauthorized users are explicitly blocked
    res.status(403).json({
      success: false,
      error: 'Access denied: you do not belong to this tenant',
    });
    return;
  }

  next();
}
