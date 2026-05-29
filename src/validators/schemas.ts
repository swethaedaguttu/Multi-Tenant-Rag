import { z } from 'zod';

// ─────────────────────────────────────────────
// Auth validators
// ─────────────────────────────────────────────

export const registerSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    name: z.string().min(2).max(100),
    tenantId: z.string().uuid('Invalid tenant ID'),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(1),
  }),
});

// ─────────────────────────────────────────────
// Tenant validators
// ─────────────────────────────────────────────

const slugRegex = /^[a-z0-9-]+$/;

export const createTenantSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(100),
    slug: z
      .string()
      .min(2)
      .max(50)
      .regex(slugRegex, 'Slug must be lowercase letters, numbers, and hyphens only'),
    description: z.string().max(500).optional(),
  }),
});

export const tenantParamSchema = z.object({
  params: z.object({
    tenantId: z.string().uuid('Invalid tenant ID'),
  }),
});

// ─────────────────────────────────────────────
// Document validators
// ─────────────────────────────────────────────

export const documentParamSchema = z.object({
  params: z.object({
    tenantId: z.string().uuid('Invalid tenant ID'),
    documentId: z.string().uuid('Invalid document ID'),
  }),
});

// ─────────────────────────────────────────────
// Query validator
// ─────────────────────────────────────────────

export const querySchema = z.object({
  params: z.object({
    tenantId: z.string().uuid('Invalid tenant ID'),
  }),
  body: z.object({
    query: z
      .string()
      .min(3, 'Query must be at least 3 characters')
      .max(1000, 'Query must not exceed 1000 characters')
      .trim(),
  }),
});

// Type exports for use in controllers
export type RegisterInput = z.infer<typeof registerSchema>['body'];
export type LoginInput = z.infer<typeof loginSchema>['body'];
export type CreateTenantInput = z.infer<typeof createTenantSchema>['body'];
export type QueryInput = z.infer<typeof querySchema>['body'];
