import { Request, Response, NextFunction } from 'express';
import { createTenant, getTenantById } from '../services/tenantService';
import { sendCreated, sendSuccess } from '../utils/response';
import { CreateTenantInput } from '../validators/schemas';

export async function create(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tenant = await createTenant(req.body as CreateTenantInput);
    sendCreated(res, tenant, 'Tenant created successfully');
  } catch (err) {
    next(err);
  }
}

export async function getById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tenant = await getTenantById(req.params['id'] as string);
    sendSuccess(res, tenant);
  } catch (err) {
    next(err);
  }
}
