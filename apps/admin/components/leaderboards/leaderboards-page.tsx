"use client";

import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { toast } from "@repo/ui/components/sonner";
import { useMutation } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { WEB_URL } from "@/lib/config";
import { api, errorMessage } from "@/lib/api";

export function LeaderboardsPage() {
  const can = useCan("settings.manage");
  const run = useMutation({
    mutationFn: () => api("/admin/leaderboards/recompute", { method: "POST" }),
    onSuccess: () => toast.success("Recompute queued — boards update within a minute"),
    onError: (err) => toast.error(errorMessage(err)),
  });
  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Leaderboards"
        description="Weekly, monthly and all-time boards per exam, rebuilt every 15 minutes."
      />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>How boards are built</CardTitle>
          <CardDescription>
            Score is the sum of percentage marks over ranked attempts in the period (negative marks
            floor at 0); ties break on accuracy. Students who opt out, or whose profiles are hidden,
            appear as anonymous. Student stats (averages, best rank, streaks) refresh at the same
            time.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button disabled={run.isPending} onClick={() => run.mutate()}>
            <RefreshCw /> Recompute now
          </Button>
          <Button variant="outline" asChild>
            <a href={`${WEB_URL}/en/leaderboard`} target="_blank" rel="noreferrer">
              View public boards
            </a>
          </Button>
        </CardContent>
      </Card>
    </>
  );
}
