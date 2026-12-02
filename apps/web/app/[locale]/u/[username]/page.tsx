import { Badge } from "@repo/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { UserAvatar } from "@/components/dashboard/user-avatar";
import { ShareButton } from "@/components/leaderboard/share-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { localName } from "@/lib/content";
import { getPublicProfile } from "@/lib/public-api";

// ISR: regenerated at most every 5 minutes.
export const revalidate = 300;

type Props = { params: Promise<{ locale: "en" | "hi"; username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, username } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  const p = await getPublicProfile(username).catch(() => null);
  const title = !p
    ? `@${username}`
    : p.isPrivate || !p.fullName
      ? t("profilePrivate", { username: p.username })
      : t("profile_public", { name: p.fullName, username: p.username });
  // Profiles are personal: not indexed by default.
  return { title, robots: { index: false, follow: false } };
}

export default async function PublicProfilePage({ params }: Props) {
  const { locale, username } = await params;
  setRequestLocale(locale);
  const p = await getPublicProfile(username);
  if (!p) notFound();
  const t = await getTranslations("PublicProfile");
  const tl = await getTranslations("Leaderboard");
  const format = await getFormatter();
  const date = (iso: string) => format.dateTime(new Date(iso), { month: "long", year: "numeric" });

  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-3xl gap-6 px-4 py-12">
        <div className="flex flex-wrap items-center gap-4">
          <UserAvatar
            name={p.fullName ?? p.username}
            url={p.avatarUrl}
            className="size-20 text-2xl"
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              {p.fullName ?? `@${p.username}`}
            </h1>
            <p className="text-muted-foreground">
              @{p.username}
              {p.district ? (
                <span className="capitalize"> · {p.district.replace(/-/g, " ")}</span>
              ) : null}
            </p>
            {p.memberSince ? (
              <p className="text-xs text-muted-foreground">
                {t("memberSince", { date: date(p.memberSince) })}
              </p>
            ) : null}
          </div>
          {!p.isPrivate ? <ShareButton title={p.fullName ?? p.username} /> : null}
        </div>

        {p.isPrivate ? (
          <Card>
            <CardContent className="flex items-center gap-2 text-muted-foreground">
              <Lock className="size-4" /> {t("private")}
            </CardContent>
          </Card>
        ) : (
          <>
            {p.bio || p.qualification ? (
              <div className="grid gap-1">
                {p.bio ? <p>{p.bio}</p> : null}
                {p.qualification ? (
                  <p className="text-sm text-muted-foreground">{p.qualification}</p>
                ) : null}
              </div>
            ) : null}
            {p.targetExams.length ? (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">{t("preparingFor")}</span>
                {p.targetExams.map((e) => (
                  <Badge key={e.slug} variant="secondary">
                    {localName(e, locale)}
                  </Badge>
                ))}
              </div>
            ) : null}

            {p.exams === null ? (
              <p className="text-sm text-muted-foreground">{t("scoresHidden")}</p>
            ) : (
              p.exams.map((e) => (
                <Card key={e.slug}>
                  <CardHeader className="flex-row items-center justify-between">
                    <CardTitle>{localName(e, locale)}</CardTitle>
                    <Link
                      href={`/leaderboard/${e.slug}`}
                      className="text-sm text-muted-foreground hover:underline"
                    >
                      {t("leaderboard")}
                    </Link>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      {[
                        [t("testsTaken"), e.testsTaken],
                        [t("avgScore"), e.avgScore == null ? "—" : `${e.avgScore}%`],
                        [t("accuracy"), e.accuracy == null ? "—" : `${e.accuracy}%`],
                        [t("bestRank"), e.bestRank == null ? "—" : `#${e.bestRank}`],
                        [t("streak"), e.currentStreak],
                      ].map(([label, value]) => (
                        <div key={String(label)} className="rounded-md border p-3 text-center">
                          <dd className="text-xl font-semibold">{value}</dd>
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                        </div>
                      ))}
                    </dl>
                    {Object.keys(e.ranks).length ? (
                      <div className="flex flex-wrap gap-2 text-sm">
                        {(["weekly", "monthly", "all_time"] as const).map((period) =>
                          e.ranks[period] ? (
                            <Badge key={period} variant="outline">
                              {tl(period)}: {t("rankOf", e.ranks[period])}
                            </Badge>
                          ) : null,
                        )}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))
            )}

            {p.recentTests ? (
              <Card>
                <CardHeader>
                  <CardTitle>{t("recent")}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2">
                  {p.recentTests.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("noTests")}</p>
                  ) : null}
                  {p.recentTests.map((r, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm"
                    >
                      <div>
                        <p className="font-medium">{r.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {format.dateTime(new Date(r.submittedAt), { dateStyle: "medium" })}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{r.percent}%</p>
                        <p className="text-xs text-muted-foreground">
                          {t("rankOf", { rank: r.rank, total: r.total })}
                        </p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
