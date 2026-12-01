import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AvatarCard } from "@/components/profile/avatar-card";
import { ProfileForm } from "@/components/profile/profile-form";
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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      <AvatarCard />
      <ProfileForm me={me} />
    </div>
  );
}
