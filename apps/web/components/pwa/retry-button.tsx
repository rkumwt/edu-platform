"use client";

import { Button } from "@repo/ui/components/button";

export function RetryButton({ label }: { label: string }) {
  return <Button onClick={() => window.location.reload()}>{label}</Button>;
}
