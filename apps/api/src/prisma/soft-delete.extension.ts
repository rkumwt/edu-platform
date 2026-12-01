import { Prisma } from "../generated/prisma/client.js";

/**
 * Models whose table has a `deleted_at` column. Add a model here in the same
 * PR that adds the column (e.g. "User" in Phase 2).
 */
export const SOFT_DELETE_MODELS: ReadonlySet<string> = new Set<string>(["User"]);

const READ_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

type Args = { where?: Record<string, unknown> } & Record<string, unknown>;

/**
 * Adds `deletedAt: null` to top-level reads of soft-deletable models.
 *
 * Opt out per query by mentioning deletedAt yourself, e.g.
 * `where: { deletedAt: { not: null } }` (only deleted rows) or
 * `where: { deletedAt: undefined }` (all rows, admin views).
 *
 * Limitation: relation reads through `include`/`select` are not filtered;
 * filter those explicitly where it matters.
 */
export function applySoftDeleteFilter(
  model: string | undefined,
  operation: string,
  args: Args,
): Args {
  if (!model || !SOFT_DELETE_MODELS.has(model) || !READ_OPERATIONS.has(operation)) return args;
  const where = args.where ?? {};
  if ("deletedAt" in where) return args;
  return { ...args, where: { ...where, deletedAt: null } };
}

export const softDeleteExtension = Prisma.defineExtension({
  name: "soft-delete",
  query: {
    $allModels: {
      $allOperations({ model, operation, args, query }) {
        return query(applySoftDeleteFilter(model, operation, args as Args) as typeof args);
      },
    },
  },
});
