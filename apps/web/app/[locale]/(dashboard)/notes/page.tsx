"use client";

import { Badge } from "@repo/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { useQueries } from "@tanstack/react-query";
import { FileText, Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMe } from "@/hooks/use-me";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { type FileListItem, localName, type NoteListItem } from "@/lib/content";

export default function NotesPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { data: me } = useMe();
  const exams = me?.targetExams ?? [];
  const lists = useQueries({
    queries: exams.flatMap((e) => [
      {
        queryKey: ["exam-notes", e.slug],
        queryFn: () => api<NoteListItem[]>(`/content/exams/${e.slug}/notes`),
      },
      {
        queryKey: ["exam-files", e.slug],
        queryFn: () => api<FileListItem[]>(`/content/exams/${e.slug}/files`),
      },
    ]),
  });
  const badge = (free: boolean, locked: boolean) =>
    locked ? (
      <Badge variant="secondary">
        <Lock className="size-3" /> {t("Exam.premium")}
      </Badge>
    ) : free ? (
      <Badge variant="outline">{t("Exam.free")}</Badge>
    ) : null;

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Notes.title")}</h1>
        <p className="text-muted-foreground">{t("Notes.subtitle")}</p>
      </div>
      {exams.map((exam, i) => {
        const notes = (lists[i * 2]?.data ?? []) as NoteListItem[];
        const files = (lists[i * 2 + 1]?.data ?? []) as FileListItem[];
        return (
          <Card key={exam.id}>
            <CardHeader>
              <CardTitle>
                <Link href={`/exams/${exam.slug}`} className="hover:underline">
                  {locale === "hi" ? exam.nameHi : exam.name}
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {notes.length + files.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("Exam.noNotes")}</p>
              ) : null}
              {notes.map((n) => (
                <Link
                  key={n.id}
                  href={`/exams/${exam.slug}/notes/${n.id}`}
                  className="flex items-center justify-between gap-2 rounded-md border p-3 text-sm hover:bg-muted"
                >
                  <span>
                    {n.title}
                    <span className="block text-xs text-muted-foreground">
                      {localName(n.subject, locale)} · {n.language === "hi" ? "हिन्दी" : "English"}
                    </span>
                  </span>
                  {badge(n.isFree, n.locked)}
                </Link>
              ))}
              {files.map((f) => (
                <Link
                  key={f.id}
                  href={`/files/${f.id}`}
                  className="flex items-center justify-between gap-2 rounded-md border p-3 text-sm hover:bg-muted"
                >
                  <span className="flex items-center gap-2">
                    <FileText className="size-4" /> {f.title}
                  </span>
                  {badge(f.isFree, f.locked)}
                </Link>
              ))}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
