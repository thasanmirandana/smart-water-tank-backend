import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger.js';

declare global {
  // eslint-disable-next-line no-var
  var prismaGlobal: PrismaClient | undefined;
}

export const prisma =
  globalThis.prismaGlobal ||
  new PrismaClient({
    log: [
      { emit: 'event', level: 'query' },
      { emit: 'event', level: 'error' },
      { emit: 'event', level: 'info' },
      { emit: 'event', level: 'warn' },
    ],
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.prismaGlobal = prisma;
}

// Log Prisma warnings and errors
// @ts-expect-error prisma event typing
prisma.$on('error', (e: unknown) => {
  logger.error({ err: e }, 'Prisma client error');
});

// @ts-expect-error prisma event typing
prisma.$on('warn', (e: unknown) => {
  logger.warn({ warn: e }, 'Prisma client warning');
});

/**
 * Checks if PostgreSQL database is connected and responding to queries
 */
export async function isDatabaseConnected(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    logger.error({ err: error }, 'Database health check failed');
    return false;
  }
}
