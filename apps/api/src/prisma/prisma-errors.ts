import { Prisma } from "../generated/prisma/client.js";

interface P2002Meta {
  target?: unknown;
  driverAdapterError?: {
    cause?: { constraint?: { fields?: unknown; index?: unknown }; table?: unknown };
  };
}

/**
 * Column part of a unique-constraint violation (P2002), e.g. "username" or
 * "provider_provider_account_id"; null if the error is something else.
 *
 * Prisma 7 with the pg driver adapter reports only the index name
 * (meta.driverAdapterError.cause.constraint.index = "user_profiles_username_key"),
 * not meta.target, so we strip Prisma's "<table>_" prefix and "_key" suffix.
 */
export function uniqueTarget(err: unknown): string | null {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") return null;
  const meta = err.meta as P2002Meta | undefined;
  const cause = meta?.driverAdapterError?.cause;
  const fields = meta?.target ?? cause?.constraint?.fields;
  if (Array.isArray(fields)) return fields.join(",");
  if (typeof fields === "string") return fields;

  const index = cause?.constraint?.index;
  if (typeof index === "string") {
    const table = typeof cause?.table === "string" ? cause.table : "";
    return index.replace(new RegExp(`^${table}_`), "").replace(/_key$/, "");
  }
  return "unknown";
}
