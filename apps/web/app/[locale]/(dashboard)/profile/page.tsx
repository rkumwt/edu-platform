import { Button } from "@repo/ui/components/button";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AvatarCard } from "@/components/profile/avatar-card";
import { ProfileForm } from "@/components/profile/profile-form";
import { Link } from "@/i18n/navigation";
import { getMe } from "@/lib/api/server";

type Props = { params: Promise<{ locale: "en" | "hi" }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return { title: t("profile") };
}

export default async function ProfilePage() {
  const t = await getTranslations("Profile");
  const me = await getMe(); // deduped with the layout's call
  if (!me) return null;
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>
        {me.profile.isPublic ? (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/u/${me.profile.username}`}>{t("viewPublic")}</Link>
          </Button>
        ) : null}
      </div>
      <AvatarCard />
      <ProfileForm me={me} />
    </div>
  );
}
