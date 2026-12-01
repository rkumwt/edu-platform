import type { routing } from "./i18n/routing";
import type messages from "./messages/en.json";

// Typed translations: t("Auth.login.title") is checked against en.json.
declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
