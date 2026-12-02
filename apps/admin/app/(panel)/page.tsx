"use client";

import { PERMISSIONS } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { RevenueCard } from "@/components/commerce/revenue-card";
import { PageHeader } from "@/components/panel/shell";
import { useAdminMe } from "@/hooks/use-admin";

export default function AdminHome() {
  const { data: me } = useAdminMe();
  if (!me) return null;
  return (
    <>
      <PageHeader
        title={`Welcome, ${me.fullName.split(" ")[0]}`}
        description="Stats and content tools arrive in later phases."
      />
      <div className="mb-6">
        <RevenueCard />
      </div>
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Your access</CardTitle>
          <CardDescription>
            Role: <b>{me.role.name}</b> · Exams:{" "}
            {me.examIds === null ? "all" : `${me.examIds.length} assigned`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {me.permissions.map((p) => (
            <Badge key={p} variant="secondary" title={PERMISSIONS[p].description}>
              {p}
            </Badge>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
