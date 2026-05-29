// Ambient type shim for Prisma — used when `prisma generate` cannot run
// (e.g. network-restricted CI). Replace with the generated client in production.
declare module '@prisma/client' {
  export class PrismaClient {
    constructor(options?: unknown);
    $connect(): Promise<void>;
    $disconnect(): Promise<void>;
    $queryRaw(strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
    $executeRaw(strings: TemplateStringsArray, ...values: unknown[]): Promise<number>;
    $on(event: string, listener: (e: unknown) => void): void;
    tenant: {
      findFirst(args?: unknown): Promise<unknown>;
      findUnique(args?: unknown): Promise<unknown>;
      create(args?: unknown): Promise<unknown>;
      findMany(args?: unknown): Promise<unknown[]>;
    };
    user: {
      findUnique(args?: unknown): Promise<unknown>;
      create(args?: unknown): Promise<unknown>;
    };
    document: {
      create(args?: unknown): Promise<unknown>;
      findMany(args?: unknown): Promise<unknown[]>;
      findFirst(args?: unknown): Promise<unknown>;
      update(args?: unknown): Promise<unknown>;
      delete(args?: unknown): Promise<unknown>;
    };
    documentChunk: {
      create(args?: unknown): Promise<unknown>;
      findMany(args?: unknown): Promise<unknown[]>;
    };
  }
  export type UserRole = 'ADMIN' | 'MEMBER';
  export type DocumentStatus = 'PROCESSING' | 'READY' | 'FAILED';
}
