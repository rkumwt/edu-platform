import { z } from "zod";

/**
 * Rajasthan districts (41, after the Dec 2024 reorganisation that kept 8 of
 * the 2023 new districts). Stored by slug so a rename only changes labels.
 * If the state changes districts again, edit this list — no migration needed.
 */
export const RAJASTHAN_DISTRICTS = [
  { slug: "ajmer", en: "Ajmer", hi: "अजमेर" },
  { slug: "alwar", en: "Alwar", hi: "अलवर" },
  { slug: "balotra", en: "Balotra", hi: "बालोतरा" },
  { slug: "banswara", en: "Banswara", hi: "बांसवाड़ा" },
  { slug: "baran", en: "Baran", hi: "बारां" },
  { slug: "barmer", en: "Barmer", hi: "बाड़मेर" },
  { slug: "beawar", en: "Beawar", hi: "ब्यावर" },
  { slug: "bharatpur", en: "Bharatpur", hi: "भरतपुर" },
  { slug: "bhilwara", en: "Bhilwara", hi: "भीलवाड़ा" },
  { slug: "bikaner", en: "Bikaner", hi: "बीकानेर" },
  { slug: "bundi", en: "Bundi", hi: "बूंदी" },
  { slug: "chittorgarh", en: "Chittorgarh", hi: "चित्तौड़गढ़" },
  { slug: "churu", en: "Churu", hi: "चूरू" },
  { slug: "dausa", en: "Dausa", hi: "दौसा" },
  { slug: "deeg", en: "Deeg", hi: "डीग" },
  { slug: "dholpur", en: "Dholpur", hi: "धौलपुर" },
  { slug: "didwana-kuchaman", en: "Didwana-Kuchaman", hi: "डीडवाना-कुचामन" },
  { slug: "dungarpur", en: "Dungarpur", hi: "डूंगरपुर" },
  { slug: "hanumangarh", en: "Hanumangarh", hi: "हनुमानगढ़" },
  { slug: "jaipur", en: "Jaipur", hi: "जयपुर" },
  { slug: "jaisalmer", en: "Jaisalmer", hi: "जैसलमेर" },
  { slug: "jalore", en: "Jalore", hi: "जालोर" },
  { slug: "jhalawar", en: "Jhalawar", hi: "झालावाड़" },
  { slug: "jhunjhunu", en: "Jhunjhunu", hi: "झुंझुनूं" },
  { slug: "jodhpur", en: "Jodhpur", hi: "जोधपुर" },
  { slug: "karauli", en: "Karauli", hi: "करौली" },
  { slug: "khairthal-tijara", en: "Khairthal-Tijara", hi: "खैरथल-तिजारा" },
  { slug: "kota", en: "Kota", hi: "कोटा" },
  { slug: "kotputli-behror", en: "Kotputli-Behror", hi: "कोटपूतली-बहरोड़" },
  { slug: "nagaur", en: "Nagaur", hi: "नागौर" },
  { slug: "pali", en: "Pali", hi: "पाली" },
  { slug: "phalodi", en: "Phalodi", hi: "फलोदी" },
  { slug: "pratapgarh", en: "Pratapgarh", hi: "प्रतापगढ़" },
  { slug: "rajsamand", en: "Rajsamand", hi: "राजसमंद" },
  { slug: "salumbar", en: "Salumbar", hi: "सलूंबर" },
  { slug: "sawai-madhopur", en: "Sawai Madhopur", hi: "सवाई माधोपुर" },
  { slug: "sikar", en: "Sikar", hi: "सीकर" },
  { slug: "sirohi", en: "Sirohi", hi: "सिरोही" },
  { slug: "sri-ganganagar", en: "Sri Ganganagar", hi: "श्रीगंगानगर" },
  { slug: "tonk", en: "Tonk", hi: "टोंक" },
  { slug: "udaipur", en: "Udaipur", hi: "उदयपुर" },
] as const;

export type DistrictSlug = (typeof RAJASTHAN_DISTRICTS)[number]["slug"];

export const districtSchema = z.enum(
  RAJASTHAN_DISTRICTS.map((d) => d.slug) as [DistrictSlug, ...DistrictSlug[]],
);
