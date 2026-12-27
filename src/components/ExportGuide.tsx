"use client";

import { useState } from "react";

type Platform = "whatsapp" | "instagram";

const STEPS: Record<Platform, { title: string; items: string[]; note: string }> =
  {
    whatsapp: {
      title: "How to export from WhatsApp",
      items: [
        "Open the personal or group chat in WhatsApp.",
        "Tap the contact/group name at the top (or the ⋮ menu on Android).",
        "Select Export chat → Without media (faster and smaller).",
        "Save the .zip or .txt file to your phone and upload it above.",
      ],
      note: "If Advanced Chat Privacy is turned on for a chat, WhatsApp disables exporting that chat.",
    },
    instagram: {
      title: "How to export from Instagram",
      items: [
        "Go to Settings → Accounts Center → Your information and permissions.",
        "Choose Export your information → Create export.",
        "Select only Messages and choose JSON format.",
        "Wait for the download email, unzip it, and upload message_1.json (select multiple message_*.json files if your chat is split).",
      ],
      note: "Instagram can take a few minutes to hours to prepare your export file.",
    },
  };

export default function ExportGuide() {
  const [isOpen, setIsOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("whatsapp");

  const guide = STEPS[platform];

  return (
    <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/50">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-zinc-200 transition hover:text-white"
      >
        <span>How do I export my chat?</span>
        <span className="text-xs text-zinc-400">{isOpen ? "Hide" : "Show"}</span>
      </button>

      {isOpen && (
        <div className="space-y-3 border-t border-zinc-800 px-4 pb-4 pt-3">
          {/* Platform tabs */}
          <div className="flex gap-2 rounded-xl bg-zinc-950 p-1">
            {(["whatsapp", "instagram"] as Platform[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPlatform(tab)}
                className={`flex-1 rounded-lg py-1.5 text-xs font-medium capitalize transition ${
                  platform === tab
                    ? "bg-zinc-800 text-zinc-100"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <p className="text-xs font-medium text-zinc-300">{guide.title}</p>

          <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-zinc-400">
            {guide.items.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>

          <p className="rounded-lg bg-zinc-950/80 px-3 py-2 text-[11px] text-zinc-400">
            Note: {guide.note}
          </p>
        </div>
      )}
    </div>
  );
}
