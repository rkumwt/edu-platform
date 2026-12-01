import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

/** Locale-aware Link/redirect/router: `<Link href="/dashboard">` keeps the current language. */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
