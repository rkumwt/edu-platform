import { Button } from "@repo/ui/components/button";
import { GraduationCap } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LanguageSwitcher } from "./language-switcher";

export async function SiteHeader() {
  const t = await getTranslations();
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <GraduationCap className="size-5" />
          {t("Common.appName")}
        </Link>
        <nav className="flex items-center gap-1">
          <LanguageSwitcher />
          <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
            <Link href="/exams">{t("Footer.exams")}</Link>
          </Button>
          <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
            <Link href="/leaderboard">{t("Nav.leaderboard")}</Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/pricing">{t("Nav.pricing")}</Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/login">{t("Nav.login")}</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/register">{t("Nav.register")}</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
