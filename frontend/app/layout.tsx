import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mapository — Understand any codebase, instantly",
  description: "Paste a GitHub URL. See how it works.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#faf9f6] text-[#1a1a1a] antialiased">
        {children}
      </body>
    </html>
  );
}
