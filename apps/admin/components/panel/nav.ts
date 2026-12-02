import type { PermissionKey } from "@repo/types";
import {
  BookOpen,
  ClipboardList,
  FileQuestion,
  FileText,
  History,
  LayoutDashboard,
  type LucideIcon,
  NotebookPen,
  Shield,
  ShieldCheck,
  Users,
  UserCog,
  BadgeCheck,
  Receipt,
  Tag,
  Undo2,
  Coins,
  Gift,
  Megaphone,
  SlidersHorizontal,
  AtSign,
  Trophy,
  Globe,
  BellRing,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown only if the admin holds all of these. */
  requires?: PermissionKey[];
  soon?: boolean;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  { items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }] },
  {
    title: "Content",
    items: [
      {
        href: "/content/exams",
        label: "Exam pages",
        icon: Globe,
        requires: ["content.manage"],
      },
      {
        href: "/content/subjects",
        label: "Subjects & topics",
        icon: BookOpen,
        requires: ["content.manage"],
      },
      {
        href: "/content/questions",
        label: "Question bank",
        icon: FileQuestion,
        requires: ["content.manage"],
      },
      { href: "/content/tests", label: "Tests", icon: ClipboardList, requires: ["content.manage"] },
      { href: "/content/notes", label: "Notes", icon: NotebookPen, requires: ["content.manage"] },
      { href: "/content/files", label: "PDFs", icon: FileText, requires: ["content.manage"] },
    ],
  },
  {
    title: "Commerce",
    items: [
      { href: "/plans", label: "Plans", icon: Tag, requires: ["plans.manage"] },
      { href: "/orders", label: "Orders", icon: Receipt, requires: ["orders.read"] },
      {
        href: "/subscriptions",
        label: "Subscriptions",
        icon: BadgeCheck,
        requires: ["orders.read"],
      },
      { href: "/refunds", label: "Refunds", icon: Undo2, requires: ["orders.read"] },
    ],
  },
  {
    title: "Rewards",
    items: [
      { href: "/referrals", label: "Referrals", icon: Gift, requires: ["referrals.approve"] },
      {
        href: "/affiliates",
        label: "Affiliates",
        icon: Megaphone,
        requires: ["affiliates.manage"],
      },
      { href: "/points", label: "Points", icon: Coins, requires: ["points.adjust"] },
      {
        href: "/settings/referral-points",
        label: "Referral & points settings",
        icon: SlidersHorizontal,
        requires: ["settings.manage"],
      },
    ],
  },
  {
    title: "Engagement",
    items: [
      {
        href: "/notifications",
        label: "Notifications",
        icon: BellRing,
        requires: ["notifications.send"],
      },
    ],
  },
  {
    title: "Students",
    items: [
      { href: "/users", label: "Users", icon: Users, requires: ["users.read"] },
      {
        href: "/reserved-usernames",
        label: "Reserved usernames",
        icon: AtSign,
        requires: ["users.update"],
      },
      { href: "/leaderboards", label: "Leaderboards", icon: Trophy, requires: ["settings.manage"] },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/admins", label: "Admins", icon: UserCog, requires: ["admins.manage"] },
      { href: "/roles", label: "Roles", icon: Shield, requires: ["admins.manage"] },
      { href: "/activity-log", label: "Activity log", icon: History, requires: ["audit.read"] },
    ],
  },
  {
    title: "Account",
    items: [{ href: "/account/security", label: "Security", icon: ShieldCheck }],
  },
];

/** Sections/items this admin may see (empty sections are dropped). */
export function visibleNav(permissions: readonly string[]): NavSection[] {
  return NAV.map((s) => ({
    ...s,
    items: s.items.filter((i) => (i.requires ?? []).every((p) => permissions.includes(p))),
  })).filter((s) => s.items.length > 0);
}
