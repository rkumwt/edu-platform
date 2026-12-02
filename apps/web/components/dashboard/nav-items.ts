import {
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  Settings,
  Trophy,
  User,
  CreditCard,
} from "lucide-react";

/** `soon` items are shown (so students see what's coming) but disabled. */
export const NAV_ITEMS = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboard },
  { href: "/profile", key: "profile", icon: User },
  { href: "/settings", key: "settings", icon: Settings },
  { href: "/tests", key: "tests", icon: ClipboardList },
  { href: "/notes", key: "notes", icon: BookOpen },
  { href: "/dashboard/orders", key: "orders", icon: CreditCard },
  { href: "/leaderboard", key: "leaderboard", icon: Trophy, soon: true },
] as const;
