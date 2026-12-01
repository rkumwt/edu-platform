import { z } from "zod";

/** Languages the UI and content support. Add new locales here first. */
export const LANGUAGES = ["en", "hi"] as const;
export const languageSchema = z.enum(LANGUAGES);
export type Language = z.infer<typeof languageSchema>;

/** Shape returned by `GET /api/v1/health`. */
export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.string(),
  uptimeSec: z.number().nonnegative(),
  timestamp: z.iso.datetime(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
