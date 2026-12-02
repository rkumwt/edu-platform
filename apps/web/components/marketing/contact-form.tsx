"use client";

import { CONTACT_TOPICS, type ContactTopic } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { api, ApiRequestError } from "@/lib/api/client";

const empty = {
  name: "",
  email: "",
  phone: "",
  topic: "general" as ContactTopic,
  message: "",
  website: "",
};

export function ContactForm() {
  const t = useTranslations("Contact");
  const te = useTranslations("Errors");
  const [form, setForm] = useState(empty);
  const send = useMutation({
    mutationFn: () => api("/public/contact", { method: "POST", body: form }),
  });
  const set =
    (k: keyof typeof empty) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm({ ...form, [k]: e.target.value });

  if (send.isSuccess)
    return (
      <div role="status" className="grid gap-4 rounded-lg border p-6">
        <p className="flex items-center gap-2 font-medium">
          <CheckCircle2 className="size-5 text-green-600" /> {t("sent", { email: form.email })}
        </p>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            setForm(empty);
            send.reset();
          }}
        >
          {t("another")}
        </Button>
      </div>
    );

  const err = send.error instanceof ApiRequestError ? send.error : null;
  const fieldErr = err?.fieldErrors() ?? {};
  const known = ["RATE_LIMITED", "VALIDATION_ERROR", "NETWORK"] as const;
  const code = known.find((c) => c === err?.code) ?? "UNKNOWN";
  const invalid = (k: string) => (fieldErr[k] ? { "aria-invalid": true } : {});

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate();
      }}
    >
      {send.isError ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {te(code)}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="c-name">{t("name")}</Label>
          <Input
            id="c-name"
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
            value={form.name}
            onChange={set("name")}
            {...invalid("name")}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="c-email">{t("email")}</Label>
          <Input
            id="c-email"
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={set("email")}
            {...invalid("email")}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="c-phone">{t("phone")}</Label>
          <Input
            id="c-phone"
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={set("phone")}
            {...invalid("phone")}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="c-topic">{t("topic")}</Label>
          <select
            id="c-topic"
            value={form.topic}
            onChange={set("topic")}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {CONTACT_TOPICS.map((k) => (
              <option key={k} value={k}>
                {t(`topics.${k}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="c-message">{t("message")}</Label>
        <Textarea
          id="c-message"
          required
          minLength={10}
          maxLength={2000}
          rows={6}
          value={form.message}
          onChange={set("message")}
          {...invalid("message")}
        />
      </div>
      {/* Honeypot: off-screen for people, tempting for bots */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="c-website">{t("website")}</label>
        <input
          id="c-website"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={set("website")}
        />
      </div>
      <Button type="submit" className="justify-self-start" disabled={send.isPending}>
        {send.isPending ? t("sending") : t("send")}
      </Button>
    </form>
  );
}
