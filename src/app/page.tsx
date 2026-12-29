import Link from "next/link";
import FileUpload from "@/components/FileUpload";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-12 text-zinc-100">
      <div className="mb-8 max-w-md text-center">
        <span className="inline-block rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
          100% Private · Processed in your browser
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
          Chat Recap
        </h1>
        <p className="mt-2 text-sm text-zinc-400 sm:text-base">
          Turn your WhatsApp or Instagram chat export into shareable story
          cards.
        </p>
      </div>

      <FileUpload />

      <footer className="mt-8 max-w-md space-y-2 text-center text-xs text-zinc-500">
        <p>
          Your chat file never leaves your device. Everything is parsed locally.
        </p>
        <Link
          href="/privacy"
          className="inline-block text-zinc-400 underline underline-offset-4 transition hover:text-zinc-200"
        >
          Privacy Policy
        </Link>
      </footer>
    </main>
  );
}