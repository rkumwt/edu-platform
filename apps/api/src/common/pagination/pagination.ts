import { type PageMeta, type PaginationQuery } from "@repo/types";

/**
 * Return `new Paginated(items, total, query)` from a controller and the
 * response interceptor turns it into `{ data: items, meta }`.
 */
export class Paginated<T> {
  readonly meta: PageMeta;

  constructor(
    readonly items: T[],
    total: number,
    query: PaginationQuery,
  ) {
    this.meta = {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }
}

/** Converts page/pageSize into Prisma's skip/take. */
export function toSkipTake(query: PaginationQuery): { skip: number; take: number } {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}
