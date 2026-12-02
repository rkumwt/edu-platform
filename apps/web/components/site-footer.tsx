import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { SITE } from "@/lib/site";

/** Public-site footer: navigation, legal links (required by payment gateways), contact. */
export async function SiteFooter() {
  const t = await getTranslations("Footer");
  const cols: [string, [string, string][]][] = [
    [
      t("product"),
      [
        ["/exams", t("exams")],
        ["/pricing", t("pricing")],
        ["/leaderboard", t("leaderboard")],
      ],
    ],
    [
      t("company"),
      [
        ["/about", t("about")],
        ["/contact", t("contact")],
      ],
    ],
    [
      t("legal"),
      [
        ["/privacy", t("privacy")],
        ["/terms", t("terms")],
        ["/refund-policy", t("refund")],
      ],
    ],
  ];
  return (
    <footer className="mt-16 border-t bg-muted/30">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:grid-cols-4">
        <div className="space-y-2 text-sm">
          <p className="font-semibold">{SITE.name}</p>
          <p className="text-muted-foreground">
            <a href={`mailto:${SITE.email}`} className="hover:underline">
              {SITE.email}
            </a>
          </p>
          <p className="text-muted-foreground">{SITE.address}</p>
        </div>
        {cols.map(([title, links]) => (
          <nav key={title} aria-label={title} className="text-sm">
            <p className="mb-2 font-medium">{title}</p>
            <ul className="space-y-1.5">
              {links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="text-muted-foreground hover:text-foreground">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-2 border-t px-4 py-4 text-xs text-muted-foreground">
        <span>{t("rights", { year: new Date().getFullYear(), name: SITE.legalName })}</span>
        <span>{t("disclaimer")}</span>
      </div>
    </footer>
  );
}
