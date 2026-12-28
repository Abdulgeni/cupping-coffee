import { BadRequestException } from '@nestjs/common';
import { type AnyColumn, type SQL, sql } from 'drizzle-orm';

type Row = { id: string; createdAt: Date };

/** The place in a list that goes from new to old. */
export const cursorOf = (row: Row) => `${row.createdAt.toISOString()}_${row.id}`;

/** Everything after that place. */
export function olderThan(columns: { id: AnyColumn; createdAt: AnyColumn }, cursor: string): SQL {
  const [time = '', id = ''] = cursor.split('_');
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) throw new BadRequestException('This page does not exist');
  return sql`(${columns.createdAt}, ${columns.id}) < (${date.toISOString()}::timestamptz, ${id})`;
}

/** Finds a text anywhere in a column, also when it has the special signs of a pattern. */
export const withWords = (find: string) => `%${find.replace(/[\\%_]/g, '\\$&')}%`;
