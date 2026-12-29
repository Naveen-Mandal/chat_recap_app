import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chat Recap — WhatsApp & Instagram Chat Insights",
  description:
    "Upload your WhatsApp or Instagram chat export and get instant shareable recap cards. Processed locally in your browser.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-zinc-950 text-zinc-100 antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}