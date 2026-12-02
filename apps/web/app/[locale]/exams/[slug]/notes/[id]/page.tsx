import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LockedCard } from "@/components/content/locked-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { ApiRequestError } from "@/lib/api/errors";
import { serverApi } from "@/lib/api/server";
import { localName, type NoteDetail } from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";

type Props = { params: Promise<{ locale: "en" | "hi"; slug: string; id: string }> };

async function load(
  id: string,
): Promise<{ note: NoteDetail } | { locked: "login" | "subscription" }> {
  try {
    return { note: await serverApi<NoteDetail>(`/content/notes/${id}`) };
  } catch (err) {
    if (err instanceof ApiRequestError) {
      if (err.status === 404 || err.status === 400) notFound();
      if (err.code === "LOGIN_REQUIRED") return { locked: "login" };
      if (err.code === "SUBSCRIPTION_REQUIRED") return { locked: "subscription" };
    }
    throw err;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug, id } = await params;
  const r = await load(id);
  // Free notes are indexable; premium ones aren't.
  return "note" in r
    ? pageMetadata(locale, `/exams/${slug}/notes/${id}`, r.note.title, { index: r.note.isFree })
    : { robots: { index: false } };
}

export default async function NotePage({ params }: Props) {
  const { locale, slug, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Exam");
  const r = await load(id);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-10">
        {"note" in r ? (
          <article>
            <Link href={`/exams/${slug}`} className="text-sm text-muted-foreground hover:underline">
              ← {t("backToExam", { exam: localName(r.note.exam, locale) })}
            </Link>
            <h1 className="mt-3 text-3xl font-bold tracking-tight">{r.note.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {localName(r.note.subject, locale)}
              {r.note.topic ? ` · ${localName(r.note.topic, locale)}` : ""}
            </p>
            {/* bodyHtml is sanitised with an allow-list by the API before it's stored. */}
            <div
              className="prose prose-neutral mt-8 max-w-none"
              lang={r.note.language}
              dangerouslySetInnerHTML={{ __html: r.note.bodyHtml }}
            />
          </article>
        ) : (
          <LockedCard
            needsLogin={r.locked === "login"}
            next={`/${locale}/exams/${slug}/notes/${id}`}
          />
        )}
      </main>
      <SiteFooter />
    </>
  );
}
