"use client";

import type { AttemptDto, AttemptResultDto, OptionKey } from "@repo/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  Loader2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FormAlert } from "@/components/auth/form-alert";
import { useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";
import { useAutosave } from "./use-autosave";
import { formatClock, useCountdown } from "./use-countdown";

export function AttemptScreen({ attempt }: { attempt: AttemptDto }) {
  const t = useTranslations("Attempt");
  const router = useRouter();
  const toMessage = useErrorMessage();
  const total = attempt.questions.length;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey | null>>(attempt.answers);
  // "Marked for review" is a personal reminder, kept in this browser only.
  const reviewKey = `review:${attempt.id}`;
  const [review, setReview] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(localStorage.getItem(reviewKey) ?? "[]") as string[];
    } catch {
      return [];
    }
  });
  const [confirming, setConfirming] = useState(false);
  const left = useCountdown(attempt.deadlineAt, attempt.serverNow);
  const { queue, flush, state } = useAutosave(attempt.id);
  const submittedRef = useRef(false);

  useEffect(() => localStorage.setItem(reviewKey, JSON.stringify(review)), [review, reviewKey]);

  const submit = useMutation({
    mutationFn: async () => {
      await flush().catch(() => undefined);
      return api<AttemptResultDto>(`/attempts/${attempt.id}/submit`, {
        method: "POST",
        body: { answers },
      });
    },
    onSuccess: (r) => {
      submittedRef.current = true;
      localStorage.removeItem(reviewKey);
      router.replace(`/results/${r.attemptId}`);
    },
  });

  // Auto-submit at zero (the server would finalise anyway; this shows the result right away).
  useEffect(() => {
    if (left === 0 && !submittedRef.current && !submit.isPending && !submit.isSuccess)
      submit.mutate();
  }, [left, submit]);

  // Warn before closing the tab mid-test.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (submittedRef.current) return;
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const q = attempt.questions[index]!;
  const choose = useCallback(
    (key: OptionKey | null) => {
      setAnswers((a) => ({ ...a, [q.id]: key }));
      queue(q.id, key);
    },
    [q.id, queue],
  );

  // Keyboard: 1–5 / A–E choose, ←/→ navigate.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirming || (e.target as HTMLElement).tagName === "INPUT") return;
      const k = e.key.toUpperCase();
      const byLetter = q.options.find((o) => o.key === k);
      const byNumber = q.options[Number(e.key) - 1];
      if (byLetter || byNumber) choose((byLetter ?? byNumber)!.key);
      else if (e.key === "ArrowRight") setIndex((i) => Math.min(total - 1, i + 1));
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q, choose, total, confirming]);

  const answeredCount = useMemo(
    () => attempt.questions.filter((x) => answers[x.id]).length,
    [answers, attempt.questions],
  );
  const lowTime = left <= 60;

  if (left === 0 || submit.isPending) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <Loader2 className="size-6 animate-spin" />
        <p>{left === 0 ? t("timeUp") : t("submitting")}</p>
        <FormAlert message={submit.isError ? toMessage(submit.error) : null} />
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b bg-background px-4 py-2">
        <p className="min-w-0 flex-1 truncate font-medium">{attempt.testTitle}</p>
        <span
          className="hidden text-xs text-muted-foreground sm:flex sm:items-center sm:gap-1"
          aria-live="polite"
        >
          {state === "saving" ? (
            <>
              <Loader2 className="size-3 animate-spin" /> {t("saving")}
            </>
          ) : state === "error" ? (
            <>
              <CloudOff className="size-3 text-destructive" /> {t("offline")}
            </>
          ) : (
            <>
              <CheckCircle2 className="size-3" /> {t("saved")}
            </>
          )}
        </span>
        <span
          className={cn(
            "flex items-center gap-1 rounded-md px-2 py-1 font-mono text-lg tabular-nums",
            lowTime ? "bg-destructive text-white" : "bg-muted",
          )}
          role="timer"
          aria-label={t("timeLeft")}
        >
          <Clock className="size-4" /> {formatClock(left)}
        </span>
        <Button onClick={() => setConfirming(true)}>{t("submit")}</Button>
      </header>

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-6 p-4 lg:grid-cols-[1fr_280px]">
        <section aria-labelledby="question-heading">
          <p id="question-heading" className="mb-2 text-sm text-muted-foreground">
            {t("question", { n: index + 1, total })}
          </p>
          <h1 className="mb-6 whitespace-pre-wrap text-lg font-medium" lang={q.language}>
            {q.text}
          </h1>
          <div role="radiogroup" aria-labelledby="question-heading" className="grid gap-3">
            {q.options.map((o) => {
              const selected = answers[q.id] === o.key;
              return (
                <button
                  key={o.key}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => choose(o.key)}
                  lang={q.language}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-4 text-left transition-colors",
                    selected
                      ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                      : "hover:bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-sm",
                      selected && "bg-primary text-primary-foreground",
                    )}
                  >
                    {o.key}
                  </span>
                  <span className="pt-0.5">{o.text}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant="outline" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              <ChevronLeft /> {t("previous")}
            </Button>
            <Button variant="ghost" disabled={!answers[q.id]} onClick={() => choose(null)}>
              {t("clear")}
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                setReview((r) => (r.includes(q.id) ? r.filter((x) => x !== q.id) : [...r, q.id]))
              }
            >
              <Bookmark className={cn(review.includes(q.id) && "fill-current")} />{" "}
              {review.includes(q.id) ? t("unmarkReview") : t("markReview")}
            </Button>
            <Button
              className="ml-auto"
              disabled={index === total - 1}
              onClick={() => setIndex(index + 1)}
            >
              {t("next")} <ChevronRight />
            </Button>
          </div>
        </section>

        <aside
          className="rounded-lg border p-4 lg:sticky lg:top-16 lg:self-start"
          aria-label={t("palette")}
        >
          <p className="mb-3 text-sm font-medium">{t("palette")}</p>
          <div className="grid grid-cols-6 gap-2">
            {attempt.questions.map((x, i) => (
              <button
                key={x.id}
                onClick={() => setIndex(i)}
                aria-label={`${i + 1}`}
                aria-current={i === index}
                className={cn(
                  "relative flex size-9 items-center justify-center rounded-md border text-sm",
                  answers[x.id] && "border-emerald-600 bg-emerald-600 text-white",
                  i === index && "ring-2 ring-primary ring-offset-1",
                )}
              >
                {i + 1}
                {review.includes(x.id) ? (
                  <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-amber-500" />
                ) : null}
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="size-3 rounded-sm bg-emerald-600" /> {t("legendAnswered")} (
              {answeredCount})
            </span>
            <span className="flex items-center gap-2">
              <span className="size-3 rounded-full bg-amber-500" /> {t("legendReview")} (
              {review.length})
            </span>
            <span className="flex items-center gap-2">
              <span className="size-3 rounded-sm border" /> {t("legendNotAnswered")} (
              {total - answeredCount})
            </span>
          </div>
        </aside>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("confirmBody", { answered: answeredCount, total, review: review.length })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("keepGoing")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => submit.mutate()}>{t("submit")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
