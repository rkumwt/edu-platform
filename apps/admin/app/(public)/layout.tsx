import { ShieldCheck } from "lucide-react";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-muted px-4 py-10">
      <div className="flex items-center gap-2 font-semibold">
        <ShieldCheck className="size-5" /> RPSC Exam Prep · Admin
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
