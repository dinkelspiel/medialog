import { Prisma } from '@/prisma/generated/client';
import prisma from '@/server/db';

/** Runs SQL and gives ordinary numbers: ids, counts and averages come out of MySQL as BigInt and Decimal. */
export const sqlRows = async <T extends Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> => {
  const rows = await prisma.$queryRaw<Record<string, unknown>[]>(Prisma.sql(strings, ...values));
  return rows.map(row =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key, typeof value === 'bigint' || Prisma.Decimal.isDecimal(value) ? Number(value) : value])
    )
  ) as T[];
};
