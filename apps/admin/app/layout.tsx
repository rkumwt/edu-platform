import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Admin · RPSC Exam Prep",
  robots: { index: false, follow: false, nocache: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
