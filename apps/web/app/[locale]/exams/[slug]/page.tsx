import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { FileText, Lock, NotebookPen, Timer } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FaqList } from "@/components/faq-list";
import { breadcrumbLd, courseLd, faqLd, JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import {
  type ExamOverview,
  type FileListItem,
  localName,
  type NoteListItem,
  type TestListItem,
} from "@/lib/content";
import { absoluteUrl, pageMetadata } from "@/lib/metadata";
import { getPublic } from "@/lib/public-api";

// Static per exam, regenerated at most every 5 minutes. Fetched without the
// visitor's cookies, so premium items always show as "Premium" here; access
// is checked when the test/note is opened.
export const revalidate = 300;

type Props = { params: Promise<{ locale: "en" | "hi"; slug: string }> };

const load = (slug: string) =>
  getPublic<ExamOverview>(`/content/exams/${encodeURIComponent(slug)}`, 300);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const exam = await load(slug);
  if (!exam) return {};
  const t = await getTranslations({ locale, namespace: "Meta" });
  const name = localName(exam, locale);
  return pageMetadata(locale, `/exams/${slug}`, name, {
    description: (locale === "hi" ? exam.summaryHi : exam.summary) ?? t("examDesc", { exam: name }),
  });
}

export default async function ExamPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const exam = await load(slug);
  if (!exam) notFound();
  const t = await getTranslations("Exam");
  const tt = await getTranslations("Tests");
  const tm = await getTranslations("Meta");
  const s = encodeURIComponent(slug);
  const [notes, files, tests] = await Promise.all([
    getPublic<NoteListItem[]>(`/content/exams/${s}/notes`, 300).then((r) => r ?? []),
    getPublic<FileListItem[]>(`/content/exams/${s}/files`, 300).then((r) => r ?? []),
    getPublic<TestListItem[]>(`/tests?exam=${s}`, 300).then((r) => r ?? []),
  ]);
  const hi = locale === "hi";
  const name = localName(exam, locale);
  const summary = (hi ? exam.summaryHi : exam.summary) ?? tm("examDesc", { exam: name });
  const faqs = exam.faqs.map((f) => ({ q: hi ? f.qHi : f.q, a: hi ? f.aHi : f.a }));
  const url = absoluteUrl(locale, `/exams/${slug}`);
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
        <JsonLd
          data={[
            courseLd({ name, description: summary, url, locale }),
            breadcrumbLd([
              [t("home"), absoluteUrl(locale, "/")],
              [t("allExams"), absoluteUrl(locale, "/exams")],
              [name, url],
            ]),
            ...(faqs.length ? [faqLd(faqs)] : []),
          ]}
        />
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <Link href="/" className="hover:underline">
            {t("home")}
          </Link>{" "}
          /{" "}
          <Link href="/exams" className="hover:underline">
            {t("allExams")}
          </Link>{" "}
          / <span aria-current="page">{name}</span>
        </nav>
        <section className="grid gap-4">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{name}</h1>
          <p className="max-w-3xl text-lg text-muted-foreground">{summary}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/register">{t("startFree")}</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/pricing">{t("seePlans")}</Link>
            </Button>
            <Button variant="ghost" asChild>
              <Link href={`/leaderboard/${slug}`}>{t("leaderboard")}</Link>
            </Button>
          </div>
        </section>
        {exam.pattern.length ? (
          <section aria-labelledby="pattern" className="grid gap-3">
            <h2 id="pattern" className="text-xl font-semibold">
              {t("pattern")}
            </h2>
            <dl className="divide-y rounded-md border">
              {exam.pattern.map((r) => (
                <div key={r.label} className="grid gap-1 p-3 text-sm sm:grid-cols-3">
                  <dt className="text-muted-foreground">{hi ? r.labelHi : r.label}</dt>
                  <dd className="sm:col-span-2">{hi ? r.valueHi : r.value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-muted-foreground">{t("patternNote")}</p>
          </section>
        ) : null}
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
        {faqs.length ? (
          <section aria-labelledby="faq" className="grid gap-3">
            <h2 id="faq" className="text-xl font-semibold">
              {t("faq")}
            </h2>
            <FaqList items={faqs} />
          </section>
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
