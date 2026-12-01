import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RPSC Technical Exam Prep",
  description:
    "Preparation platform for Rajasthan technical government exams: RPSC Programmer, ACP, Informatics Assistant and more.",
};

// Phase 3 moves this under app/[locale]/ with next-intl (en / hi).
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
