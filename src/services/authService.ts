import bcrypt from 'bcryptjs';
import { prisma } from '../db/prisma';
import { signToken } from '../utils/jwt';
import { AppError } from '../middleware/errorHandler';
import { RegisterInput, LoginInput } from '../validators/schemas';
import { JwtPayload } from '../types';

const SALT_ROUNDS = 12;

// Local shape interfaces — matches what Prisma returns
// (avoids dependency on generated client types during offline build)
interface DbUser {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: 'ADMIN' | 'MEMBER';
  tenantId: string;
  isActive: boolean;
  tenant: { isActive: boolean };
}

interface DbUserCreated {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'MEMBER';
  tenantId: string;
}

interface DbTenant {
  id: string;
  name: string;
  isActive: boolean;
}

export interface AuthTokenResponse {
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
    tenantId: string;
  };
}

/**
 * Registers a new user within a specific tenant.
 * Validates that the tenant exists and the email isn't already taken.
 */
export async function registerUser(input: RegisterInput): Promise<AuthTokenResponse> {
  // Verify tenant exists and is active
  const tenant = (await prisma.tenant.findFirst({
    where: { id: input.tenantId, isActive: true },
  })) as DbTenant | null;

  if (!tenant) {
    throw new AppError('Tenant not found or inactive', 404);
  }

  // Check for duplicate email (global uniqueness)
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existing) {
    throw new AppError('Email already in use', 409);
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  const user = (await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      tenantId: input.tenantId,
    },
  })) as DbUserCreated;

  const payload: JwtPayload = {
    userId: user.id,
    tenantId: user.tenantId,
    email: user.email,
    role: user.role,
  };

  return {
    token: signToken(payload),
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tenantId: user.tenantId,
    },
  };
}

/**
 * Authenticates a user by email/password and returns a JWT.
 * Uses constant-time comparison via bcrypt to prevent timing attacks.
 */
export async function loginUser(input: LoginInput): Promise<AuthTokenResponse> {
  const user = (await prisma.user.findUnique({
    where: { email: input.email },
    include: { tenant: { select: { isActive: true } } },
  })) as DbUser | null;

  // Always run bcrypt compare even if user not found — prevents user enumeration
  const dummyHash = '$2a$12$invalidhashfortimingnormalization000000';
  const passwordMatch = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? dummyHash
  );

  if (!user || !passwordMatch || !user.isActive || !user.tenant.isActive) {
    throw new AppError('Invalid email or password', 401);
  }

  const payload: JwtPayload = {
    userId: user.id,
    tenantId: user.tenantId,
    email: user.email,
    role: user.role,
  };

  return {
    token: signToken(payload),
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tenantId: user.tenantId,
    },
  };
}
