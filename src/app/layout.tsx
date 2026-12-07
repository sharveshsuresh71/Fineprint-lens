import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FinePrint Lens — See the catch before you commit",
  description: "Find hidden fees, automatic renewals and pressure tactics in fine print.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
