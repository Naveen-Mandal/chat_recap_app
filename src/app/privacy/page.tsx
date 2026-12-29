import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — Chat Recap",
  description:
    "How Chat Recap handles your WhatsApp and Instagram chat exports safely and privately.",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-12 text-zinc-100">
      <article className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link
            href="/"
            className="text-xs font-medium text-emerald-400 transition hover:text-emerald-300"
          >
            ← Back to Chat Recap
          </Link>
          <h1 className="mt-4 text-3xl font-bold tracking-tight">
            Privacy Policy
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Simple version: your raw chat files stay on your device.
          </p>
        </div>

        <section className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-base font-semibold text-white">
            1. Local file processing
          </h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            When you upload a WhatsApp (.txt / .zip) or Instagram (.json / .zip)
            chat export, it is unzipped, parsed, and analyzed entirely inside
            your browser using a Web Worker. Your raw chat file is never
            uploaded to or stored on our servers.
          </p>
        </section>

        <section className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-base font-semibold text-white">
            2. Optional AI Summary
          </h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            Generating an AI summary is completely optional and only happens if
            you check the consent box and tap &ldquo;Generate AI Summary&rdquo;.
            Before anything leaves your device:
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
            <li>Participant names are replaced with placeholders (Person A, Person B, etc.).</li>
            <li>Phone numbers, email addresses, and links are removed.</li>
            <li>Only a small masked sample of messages and summary stats are sent to the Gemini API to generate your recap.</li>
            <li>Real names are restored only inside your browser after the AI responds.</li>
          </ul>
        </section>

        <section className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-base font-semibold text-white">
            3. Storage, logging &amp; analytics
          </h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            We do not create accounts, do not save your chats in a database, and
            do not log message text on our server. Generated recap images are
            created locally in your browser. We use cookie-free Vercel Web
            Analytics solely to count anonymous page views and traffic sources
            (never chat content, names, or files).
          </p>
        </section>

        <section className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-base font-semibold text-white">
            4. Shared chats &amp; consent
          </h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            Remember that exported chats include messages from other people.
            Only upload chats you have the right to view, and avoid sharing
            private information without their permission.
          </p>
        </section>
      </article>
    </main>
  );
}
