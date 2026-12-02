import { Badge } from "@repo/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { FileText, Lock, NotebookPen, Timer } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { ApiRequestError } from "@/lib/api/errors";
import { serverApi } from "@/lib/api/server";
import {
  type ExamOverview,
  type FileListItem,
  localName,
  type NoteListItem,
  type TestListItem,
} from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";

type Props = { params: Promise<{ locale: "en" | "hi"; slug: string }> };

async function load(slug: string) {
  try {
    return await serverApi<ExamOverview>(`/content/exams/${encodeURIComponent(slug)}`);
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 404) notFound();
    throw err;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const exam = await load(slug);
  return pageMetadata(locale, `/exams/${slug}`, localName(exam, locale));
}

export default async function ExamPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Exam");
  const tt = await getTranslations("Tests");
  const exam = await load(slug);
  const [notes, files, tests] = await Promise.all([
    serverApi<NoteListItem[]>(`/content/exams/${slug}/notes`),
    serverApi<FileListItem[]>(`/content/exams/${slug}/files`),
    serverApi<TestListItem[]>(`/tests?exam=${slug}`),
  ]);
  const tag = (free: boolean, locked: boolean) =>
    locked ? (
      <Badge variant="secondary">
        <Lock className="size-3" /> {t("premium")}
      </Badge>
    ) : free ? (
      <Badge variant="outline">{t("free")}</Badge>
    ) : null;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">{localName(exam, locale)}</h1>
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Timer className="size-4" /> {t("tests")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {tests.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noTests")}</p>
              ) : null}
              {tests.map((test) => (
                <Link
                  key={test.id}
                  href={`/tests/${test.id}`}
                  className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted"
                >
                  <span>
                    <span className="font-medium">{test.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {tt("questions", { count: test.questionCount })} ·{" "}
                      {tt("minutes", { count: test.durationMin })}
                    </span>
                  </span>
                  {tag(test.isFree, test.locked)}
                </Link>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("subjects")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-2 text-sm">
                {exam.subjects.map((s) => (
                  <li key={s.id}>
                    <span className="font-medium">{localName(s, locale)}</span>
                    <span className="block text-muted-foreground">
                      {s.topics.map((tp) => localName(tp, locale)).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <NotebookPen className="size-4" /> {t("notes")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {notes.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noNotes")}</p>
              ) : null}
              {notes.map((n) => (
                <Link
                  key={n.id}
                  href={`/exams/${slug}/notes/${n.id}`}
                  className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted"
                >
                  <span>
                    <span className="font-medium">{n.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {localName(n.subject, locale)}
                      {n.topic ? ` · ${localName(n.topic, locale)}` : ""} ·{" "}
                      {n.language === "hi" ? "हिन्दी" : "English"}
                    </span>
                  </span>
                  {tag(n.isFree, n.locked)}
                </Link>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="size-4" /> {t("files")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {files.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noFiles")}</p>
              ) : null}
              {files.map((f) => (
                <Link
                  key={f.id}
                  href={`/files/${f.id}`}
                  className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm hover:bg-muted"
                >
                  {f.title} {tag(f.isFree, f.locked)}
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </main>
    </>
  );
}
