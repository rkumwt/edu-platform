import { SITE } from "@/lib/site";
import { SITE_URL } from "@/lib/metadata";

/** Renders schema.org JSON-LD. `<` is escaped so content can't close the script tag. */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export const organizationLd = () => ({
  "@context": "https://schema.org",
  "@type": "EducationalOrganization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE.name,
  url: SITE_URL,
  email: SITE.email,
  ...(SITE.phone ? { telephone: SITE.phone } : {}),
  address: { "@type": "PostalAddress", streetAddress: SITE.address, addressCountry: "IN" },
});

export const websiteLd = (locale: string) => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE.name,
  url: `${SITE_URL}/${locale}`,
  inLanguage: locale === "hi" ? "hi-IN" : "en-IN",
  publisher: { "@id": `${SITE_URL}/#organization` },
});

/** items: [name, absolute URL] from the home page down. */
export const breadcrumbLd = (items: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, item], i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    item,
  })),
});

export const faqLd = (faqs: { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
});

export const courseLd = (c: {
  name: string;
  description: string;
  url: string;
  locale: string;
}) => ({
  "@context": "https://schema.org",
  "@type": "Course",
  name: c.name,
  description: c.description,
  url: c.url,
  inLanguage: ["en-IN", "hi-IN"],
  provider: {
    "@id": `${SITE_URL}/#organization`,
    "@type": "EducationalOrganization",
    name: SITE.name,
  },
  hasCourseInstance: {
    "@type": "CourseInstance",
    courseMode: "online",
    courseWorkload: "PT1H",
  },
  offers: { "@type": "Offer", category: "Free", price: 0, priceCurrency: "INR" },
});
