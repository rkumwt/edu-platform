/**
 * Profile completion %, shown as a progress widget. Ten equally weighted
 * items; username is always set, so new users start at 20% with a name.
 */
export interface CompletionInput {
  fullName: string | null;
  username: string | null;
  avatarKey: string | null;
  bio: string | null;
  phone: string | null;
  qualification: string | null;
  district: string | null;
  city: string | null;
  targetExamCount: number;
  emailVerified: boolean;
}

export function profileCompletion(p: CompletionInput): number {
  const checks = [
    Boolean(p.fullName?.trim()),
    Boolean(p.username),
    Boolean(p.avatarKey),
    Boolean(p.bio?.trim()),
    Boolean(p.phone),
    Boolean(p.qualification?.trim()),
    Boolean(p.district),
    Boolean(p.city?.trim()),
    p.targetExamCount > 0,
    p.emailVerified,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
