import type { Metadata } from "next";
import "./globals.css";

// Root layout. Phase 0: the legacy app has moved to /legacy (reference only).
// Brand fonts, design tokens, providers and session handling arrive in Phase 1
// (docs/design-system/brand-and-design-system.md). Only finished screens are routed.

export const metadata: Metadata = {
  title: {
    template: "%s | Phronesis Homeschool",
    default: "Phronesis Homeschool",
  },
  description:
    "Phronesis Homeschool: structured CBC learning, verified teachers and live classes for learners in Grades 7–12 across Kenya.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-KE">
      <body>{children}</body>
    </html>
  );
}
