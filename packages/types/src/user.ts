import { z } from "zod";
import { districtSchema } from "./districts.js";
import { languageSchema } from "./common.js";

/**
 * Usernames: 3–30 chars, lowercase letters, digits and underscore, starting
 * with a letter. Stored lowercase so "Rajesh" and "rajesh" can't both exist.
 */
export const USERNAME_REGEX = /^[a-z][a-z0-9_]{2,29}$/;
export const usernameSchema = z.string().trim().toLowerCase().regex(USERNAME_REGEX, {
  message: "3–30 characters: letters, numbers and _, starting with a letter",
});

/** Indian mobile number, stored as +91XXXXXXXXXX. */
export const phoneSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ""))
  .pipe(
    z.string().regex(/^(\+91)?[6-9]\d{9}$/, { message: "Enter a valid 10-digit mobile number" }),
  )
  .transform((s) => (s.startsWith("+91") ? s : `+91${s}`));

const nullableText = (max: number) => z.string().trim().max(max).nullable();

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(80),
    username: usernameSchema,
    bio: nullableText(300),
    phone: phoneSchema.nullable(),
    qualification: nullableText(120),
    district: districtSchema.nullable(),
    city: nullableText(80),
    preferredLanguage: languageSchema,
    isPublic: z.boolean(),
    showScores: z.boolean(),
    showDistrict: z.boolean(),
    showOnLeaderboard: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const onboardingSchema = z.object({
  targetExamIds: z.array(z.uuid()).min(1, { message: "Pick at least one exam" }).max(10),
  preferredLanguage: languageSchema,
  district: districtSchema,
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const usernameAvailabilityQuerySchema = z.object({ username: z.string().max(64) });

export interface UsernameAvailability {
  username: string;
  available: boolean;
  reason?: "invalid" | "taken" | "reserved";
}

export const targetExamsSchema = z.object({
  examIds: z.array(z.uuid()).min(1, { message: "Pick at least one exam" }).max(10),
});

/**
 * Deleting an account: password users confirm with their password,
 * Google-only users by typing DELETE.
 */
export const deleteAccountSchema = z.object({
  password: z.string().max(128).optional(),
  confirm: z.literal("DELETE"),
});

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export interface ExamSummary {
  id: string;
  slug: string;
  name: string;
  nameHi: string;
  summary?: string | null;
  summaryHi?: string | null;
}

export interface UserProfileDto {
  fullName: string;
  username: string;
  avatarUrl: string | null;
  bio: string | null;
  phone: string | null;
  phoneVerified: boolean;
  qualification: string | null;
  district: string | null;
  city: string | null;
  preferredLanguage: "en" | "hi";
  onboardingCompleted: boolean;
  isPublic: boolean;
  showScores: boolean;
  showDistrict: boolean;
  showOnLeaderboard: boolean;
}

/** `GET /me`: everything the signed-in user may see about themselves. */
export interface MeDto {
  id: string;
  publicId: string;
  email: string;
  emailVerified: boolean;
  userType: "user" | "admin";
  referralCode: string;
  hasPassword: boolean;
  linkedProviders: "google"[];
  createdAt: string;
  profile: UserProfileDto;
  targetExams: ExamSummary[];
  profileCompletion: number;
}
