"use client";

import { useTranslations } from "next-intl";
import { ApiRequestError } from "./api/errors";

/**
 * Turns any error into a translated, user-facing sentence. Known API codes
 * come from messages (Errors.*); anything else falls back to the API's own
 * message or a generic one.
 */
export function useErrorMessage() {
  const t = useTranslations("Errors");
  return (err: unknown): string => {
    if (err instanceof ApiRequestError) {
      if (t.has(err.code as never)) return t(err.code as never);
      return err.status >= 500 ? t("UNKNOWN") : err.message;
    }
    if (typeof err === "string" && t.has(err as never)) return t(err as never);
    return t("UNKNOWN");
  };
}
