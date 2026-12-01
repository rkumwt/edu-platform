import { Button } from "@repo/ui/components/button";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-6xl font-bold">404</p>
      <p className="text-muted-foreground">Page not found · पेज नहीं मिला</p>
      <Button asChild>
        <Link href="/">Home</Link>
      </Button>
    </main>
  );
}
