import { prisma } from '../db/prisma';
import { AppError } from '../middleware/errorHandler';
import { CreateTenantInput } from '../validators/schemas';

interface DbTenant {
  id: string;
  name: string;
  slug: string;
}

interface TenantDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { documents: number; users: number };
}

interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
}

export async function createTenant(input: CreateTenantInput): Promise<TenantSummary> {
  const existing = (await prisma.tenant.findFirst({
    where: { OR: [{ name: input.name }, { slug: input.slug }] },
  })) as DbTenant | null;

  if (existing) {
    const field = existing.name === input.name ? 'name' : 'slug';
    throw new AppError(`Tenant with this ${field} already exists`, 409);
  }

  return prisma.tenant.create({
    data: {
      name: input.name,
      slug: input.slug,
      description: input.description,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isActive: true,
      createdAt: true,
    },
  }) as Promise<TenantSummary>;
}

export async function getTenantById(tenantId: string): Promise<TenantDetail> {
  const tenant = (await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { documents: true, users: true } },
    },
  })) as TenantDetail | null;

  if (!tenant) throw new AppError('Tenant not found', 404);
  return tenant;
}
