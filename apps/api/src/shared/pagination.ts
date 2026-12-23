import { z } from 'zod';

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
});
export type PageQuery = z.infer<typeof pageQuery>;

export const offsetOf = (p: { page: number; pageSize: number }) => (p.page - 1) * p.pageSize;

export function paginated<T>(data: T[], p: { page: number; pageSize: number }, total: number) {
  return { data, meta: { page: p.page, pageSize: p.pageSize, total } };
}
