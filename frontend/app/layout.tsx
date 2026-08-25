import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Easy-Csv Importer",
  description: "AI-powered CRM lead importer for any CSV format",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
