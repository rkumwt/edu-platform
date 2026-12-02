import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { getExams } from "@/lib/api/server";
import { SITE_URL } from "@/lib/metadata";

export const revalidate = 3600;

type Entry = [
  path: string,
  freq: MetadataRoute.Sitemap[number]["changeFrequency"],
  priority: number,
];

const STATIC_PATHS: Entry[] = [
  ["/", "weekly", 1],
  ["/exams", "weekly", 0.9],
  ["/pricing", "monthly", 0.8],
  ["/leaderboard", "daily", 0.6],
  ["/about", "yearly", 0.5],
  ["/contact", "yearly", 0.5],
  ["/privacy", "yearly", 0.2],
  ["/terms", "yearly", 0.2],
  ["/refund-policy", "yearly", 0.2],
];

/** Every indexable page in both locales, each listing its hreflang alternates. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const exams = await getExams().catch(() => []);
  const paths: Entry[] = [
    ...STATIC_PATHS,
    ...exams.flatMap((e) => [
      [`/exams/${e.slug}`, "weekly", 0.9] satisfies Entry,
      [`/leaderboard/${e.slug}`, "daily", 0.6] satisfies Entry,
    ]),
  ];
  const url = (l: string, p: string) => `${SITE_URL}/${l}${p === "/" ? "" : p}`;
  return paths.flatMap(([path, changeFrequency, priority]) =>
    routing.locales.map((locale) => ({
      url: url(locale, path),
      changeFrequency,
      priority,
      alternates: {
        languages: Object.fromEntries(
          routing.locales.map((l) => [l === "hi" ? "hi-IN" : "en-IN", url(l, path)]),
        ),
      },
    })),
  );
}
