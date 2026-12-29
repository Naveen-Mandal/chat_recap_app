"use client";

import { useRef, useState } from "react";
import type { AiSummaryResult } from "@/lib/aiSample";
import { downloadCardAsPng, shareCardAsPng } from "@/lib/shareCard";
import type { ChatStats } from "@/lib/stats";

interface SummaryShareCardProps {
  stats: ChatStats;
  aiSummary: AiSummaryResult | null;
  onClose: () => void;
}

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

export default function SummaryShareCard({
  stats,
  aiSummary,
  onClose,
}: SummaryShareCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [busyAction, setBusyAction] = useState<"share" | "save" | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const topPerson = stats.participants[0];

  const handleShare = async () => {
    if (!cardRef.current) return;
    setBusyAction("share");
    setFeedback(null);
    setError(null);

    try {
      const outcome = await shareCardAsPng(cardRef.current);
      if (outcome === "downloaded") {
        setFeedback("Image saved (share sheet not supported on this browser).");
      } else if (outcome === "shared") {
        setFeedback("Shared!");
      }
    } catch {
      setError("Could not create the share image. Please try again.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSave = async () => {
    if (!cardRef.current) return;
    setBusyAction("save");
    setFeedback(null);
    setError(null);

    try {
      await downloadCardAsPng(cardRef.current);
      setFeedback("Saved chat-recap.png!");
    } catch {
      setError("Could not save the image. Please try again.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full space-y-4 text-center"
    >
      {/* Exportable card area */}
      <div
        ref={cardRef}
        className="space-y-4 rounded-2xl border border-emerald-500/20 bg-gradient-to-b from-zinc-900 to-emerald-950/90 p-5 text-left"
      >
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
            {stats.isGroup ? "Group Chat Recap" : "Personal Chat Recap"}
          </p>
          <span className="text-[10px] text-zinc-400">chatrecap</span>
        </div>

        {aiSummary && (
          <p className="text-lg font-bold leading-snug text-white">
            {aiSummary.vibe}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-black/25 p-4">
          <div>
            <p className="text-[11px] text-zinc-400">Messages</p>
            <p className="text-xl font-bold text-white">
              {stats.totalMessages.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Streak</p>
            <p className="text-xl font-bold text-white">
              {stats.longestStreakDays} days
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Peak hour</p>
            <p className="text-base font-semibold text-white">
              {formatHour(stats.mostActiveHour)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Top emoji</p>
            <p className="text-2xl">{stats.topEmojis[0]?.emoji ?? "—"}</p>
          </div>
          {topPerson && (
            <div className="col-span-2 border-t border-white/10 pt-3">
              <p className="text-[11px] text-zinc-400">Top texter</p>
              <p className="truncate text-base font-semibold text-emerald-300">
                {topPerson.name} ({topPerson.percentage}%)
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Share & Save buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={handleShare}
          className="rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {busyAction === "share" ? "Creating..." : "Share card"}
        </button>
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={handleSave}
          className="rounded-xl border border-white/20 bg-white/5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
        >
          {busyAction === "save" ? "Saving..." : "Save PNG"}
        </button>
      </div>

      {feedback && <p className="text-xs text-emerald-300">{feedback}</p>}
      {error && <p className="text-xs text-red-300">{error}</p>}

      <button
        type="button"
        onClick={onClose}
        className="w-full rounded-xl border border-zinc-700 py-2.5 text-xs font-medium text-zinc-300 transition hover:bg-white/5"
      >
        Analyze another chat
      </button>
    </div>
  );
}
