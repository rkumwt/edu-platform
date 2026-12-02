"use client";

import type { AdminLoginStep } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { safeNext } from "@/lib/safe-path";
import { saveSetupToken } from "@/lib/setup-token";
import { ErrorBox, Field } from "./field";
import { OtpInput } from "./otp-input";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const step = await api<AdminLoginStep>("/admin/auth/login", {
        body: { email, password },
        noRefresh: true,
      });
      if (step.step === "setup-2fa") {
        saveSetupToken(step.setupToken);
        router.replace("/setup-2fa");
      } else {
        setChallenge(step.challengeToken);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/admin/auth/login/otp", {
        body: { challengeToken: challenge, code },
        noRefresh: true,
      });
      router.replace(next);
      router.refresh();
    } catch (err) {
      setCode("");
      setError(errorMessage(err));
      // An expired challenge means starting over.
      if ((err as { code?: string }).code === "STEP_EXPIRED") setChallenge(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>{challenge ? "Two-factor authentication" : "Admin sign in"}</h1>
        </CardTitle>
        <CardDescription>
          {challenge
            ? "Enter the 6-digit code from your authenticator app."
            : "Use the email you were invited with."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {challenge ? (
          <form onSubmit={submitCode} className="grid gap-4">
            <ErrorBox message={error} />
            <Field id="code" label="Authentication code">
              <OtpInput value={code} onChange={setCode} />
            </Field>
            <Button type="submit" disabled={busy || code.length !== 6}>
              Verify
            </Button>
            <Button type="button" variant="ghost" onClick={() => setChallenge(null)}>
              Back
            </Button>
          </form>
        ) : (
          <form onSubmit={submitPassword} className="grid gap-4">
            <ErrorBox message={error} />
            <Field id="email" label="Email">
              <Input
                id="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field id="password" label="Password">
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Continue"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
