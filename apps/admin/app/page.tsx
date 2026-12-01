import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";

export default function AdminHomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted px-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Admin panel</CardTitle>
          <CardDescription>Sign-in with 2FA arrives in Phase 4.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button className="w-full" disabled>
            Sign in
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
