import { z } from "zod";

/** Languages the UI and content support. Add new locales here first. */
export const LANGUAGES = ["en", "hi"] as const;
export const languageSchema = z.enum(LANGUAGES);
export type Language = z.infer<typeof languageSchema>;

export const healthStatusSchema = z.enum(["up", "down"]);

/** Shape of `data` in `GET /api/v1/health`. */
export const healthResponseSchema = z.object({
  status: z.enum(["ok", "error"]),
  service: z.string(),
  uptimeSec: z.number().nonnegative(),
  timestamp: z.iso.datetime(),
  checks: z.object({
    database: healthStatusSchema,
    redis: healthStatusSchema,
  }),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
