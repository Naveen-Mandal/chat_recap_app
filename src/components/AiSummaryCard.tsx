"use client";

import { useState } from "react";
import {
  buildAiSample,
  unmaskSummary,
  type AiSummaryResult,
} from "@/lib/aiSample";
import type { ChatStats } from "@/lib/stats";
import type { ParsedChat } from "@/lib/types";

interface AiSummaryCardProps {
  chat: ParsedChat;
  stats: ChatStats;
  result: AiSummaryResult | null;
  onResult: (summary: AiSummaryResult) => void;
}

export default function AiSummaryCard({
  chat,
  stats,
  result,
  onResult,
}: AiSummaryCardProps) {
  const [consented, setConsented] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const { payload, reverseAliasMap } = buildAiSample(chat, stats);

      const res = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as AiSummaryResult & { error?: string };

      if (!res.ok) {
        setError(data.error ?? "Could not generate AI summary.");
        return;
      }

      // Restore real names strictly inside the user's browser
      onResult(unmaskSummary(data, reverseAliasMap));
    } catch {
      setError("Network error while reaching the AI service.");
    } finally {
      setIsLoading(false);
    }
  };

  if (result) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full space-y-4 text-left"
      >
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-rose-300">
            AI Recap
          </p>
          <p className="mt-1 text-2xl font-bold text-white">{result.vibe}</p>
        </div>

        <p className="rounded-2xl bg-white/5 p-4 text-sm leading-relaxed text-zinc-200">
          {result.summary}
        </p>

        {result.highlights.length > 0 && (
          <div className="space-y-1.5 rounded-2xl bg-white/5 p-4">
            <p className="text-xs font-medium text-rose-300">Highlights</p>
            <ul className="list-disc space-y-1 pl-4 text-xs text-zinc-300">
              {result.highlights.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {result.awards.length > 0 && (
          <div className="space-y-2 rounded-2xl bg-white/5 p-4">
            <p className="text-xs font-medium text-rose-300">Fun awards</p>
            {result.awards.map((award) => (
              <div key={award.title} className="text-xs">
                <span className="font-semibold text-white">{award.title}:</span>{" "}
                <span className="text-rose-200">{award.winner}</span>{" "}
                <span className="text-zinc-400">— {award.reason}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full space-y-5 text-center"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-rose-300">
          Optional AI Insights
        </p>
        <p className="mt-2 text-2xl font-bold text-white">
          Want a fun AI summary?
        </p>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">
          Only a small masked sample (key bursts &amp; top-reacted lines) is
          sent to Gemini. Names become Person A/B, and phone numbers, emails,
          and links are removed before leaving your device.
        </p>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-white/5 p-3 text-left text-xs text-zinc-300">
        <input
          type="checkbox"
          checked={consented}
          onChange={(e) => setConsented(e.target.checked)}
          className="mt-0.5 accent-rose-400"
        />
        <span>
          I agree to send masked chat snippets to generate an AI recap.
        </span>
      </label>

      <button
        type="button"
        disabled={!consented || isLoading}
        onClick={handleGenerate}
        className="w-full rounded-xl bg-rose-500 py-3 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isLoading ? "Generating..." : "Generate AI Summary"}
      </button>

      {error && (
        <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {error}
        </p>
      )}

      <p className="text-[11px] text-zinc-500">
        Prefer staying 100% offline? Just tap Next to skip.
      </p>
    </div>
  );
}
