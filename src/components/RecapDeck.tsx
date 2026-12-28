"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { AiSummaryResult } from "@/lib/aiSample";
import type { ChatStats } from "@/lib/stats";
import type { ParsedChat } from "@/lib/types";
import AiSummaryCard from "./AiSummaryCard";

interface RecapDeckProps {
  chat: ParsedChat;
  stats: ChatStats;
  onClose: () => void;
}

interface SlideDef {
  id: string;
  gradient: string;
  content: React.ReactNode;
}

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

function formatDate(timestamp: number | null): string {
  if (!timestamp) return "—";
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateKey(key: string | null): string {
  if (!key) return "—";
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatReplyTime(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 1) return "< 1 min";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function buildSlides(
  chat: ParsedChat,
  stats: ChatStats,
  aiSummary: AiSummaryResult | null,
  onAiSummary: (summary: AiSummaryResult) => void,
  onClose: () => void
): SlideDef[] {
  const maxHourCount = Math.max(...stats.hourlyActivity, 1);
  const topPerson = stats.participants[0];

  const slides: SlideDef[] = [
    {
      id: "intro",
      gradient: "from-emerald-950 via-zinc-950 to-zinc-950",
      content: (
        <div className="flex flex-col items-center text-center">
          <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            {stats.isGroup ? "Group Chat Recap" : "Personal Chat Recap"}
          </span>
          <p className="mt-6 text-sm text-zinc-400">
            {formatDate(stats.firstMessageAt)} –{" "}
            {formatDate(stats.lastMessageAt)}
          </p>
          <p className="mt-4 text-6xl font-extrabold tracking-tight text-white">
            {stats.totalMessages.toLocaleString()}
          </p>
          <p className="mt-2 text-lg text-zinc-300">messages exchanged</p>
          <p className="mt-8 text-xs text-zinc-500">
            Tap right or swipe to continue →
          </p>
        </div>
      ),
    },
    {
      id: "volume",
      gradient: "from-indigo-950 via-zinc-950 to-zinc-950",
      content: (
        <div className="w-full space-y-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-300">
            By the numbers
          </p>
          <div>
            <p className="text-5xl font-extrabold text-white">
              {stats.totalWords.toLocaleString()}
            </p>
            <p className="mt-1 text-base text-zinc-300">words typed together</p>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-2xl bg-white/5 p-4">
              <p className="text-2xl font-bold text-white">
                {stats.activeDays.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-zinc-400">active days</p>
            </div>
            <div className="rounded-2xl bg-white/5 p-4">
              <p className="text-2xl font-bold text-white">
                {stats.totalMedia.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-zinc-400">media shared</p>
            </div>
            <div className="rounded-2xl bg-white/5 p-4">
              <p className="text-2xl font-bold text-white">
                {stats.participants.length}
              </p>
              <p className="mt-1 text-xs text-zinc-400">participants</p>
            </div>
            <div className="rounded-2xl bg-white/5 p-4">
              <p className="text-2xl font-bold text-white">
                {stats.totalDeleted.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-zinc-400">deleted texts</p>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "streak",
      gradient: "from-amber-950 via-zinc-950 to-zinc-950",
      content: (
        <div className="flex flex-col items-center text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
            Unstoppable
          </p>
          <p className="mt-6 text-7xl font-extrabold text-white">
            {stats.longestStreakDays}
          </p>
          <p className="mt-2 text-xl text-zinc-200">
            {stats.longestStreakDays === 1 ? "day streak" : "days in a row"}
          </p>
          {stats.longestStreakStart && stats.longestStreakEnd && (
            <p className="mt-4 rounded-full bg-white/5 px-4 py-1.5 text-xs text-zinc-300">
              {formatDateKey(stats.longestStreakStart)} →{" "}
              {formatDateKey(stats.longestStreakEnd)}
            </p>
          )}
          {stats.mostActiveDay && (
            <div className="mt-8 w-full rounded-2xl bg-white/5 p-4">
              <p className="text-xs text-zinc-400">Busiest single day</p>
              <p className="mt-1 text-base font-semibold text-white">
                {formatDateKey(stats.mostActiveDay.date)}
              </p>
              <p className="text-xs text-amber-300">
                {stats.mostActiveDay.count.toLocaleString()} messages
              </p>
            </div>
          )}
        </div>
      ),
    },
    {
      id: "peak-time",
      gradient: "from-cyan-950 via-zinc-950 to-zinc-950",
      content: (
        <div className="w-full space-y-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">
            When you talk most
          </p>
          <div>
            <p className="text-5xl font-extrabold text-white">
              {formatHour(stats.mostActiveHour)}
            </p>
            <p className="mt-2 text-sm text-zinc-300">
              and your busiest day is{" "}
              <span className="font-semibold text-white">
                {WEEKDAYS[stats.mostActiveWeekday]}
              </span>
            </p>
          </div>

          {/* Mini 24-hour bar chart */}
          <div className="rounded-2xl bg-white/5 p-4">
            <div className="flex h-24 items-end gap-0.5">
              {stats.hourlyActivity.map((count, hour) => {
                const heightPct = Math.max((count / maxHourCount) * 100, 3);
                const isPeak = hour === stats.mostActiveHour;
                return (
                  <div
                    key={hour}
                    className={`flex-1 rounded-t-sm transition-all ${
                      isPeak ? "bg-cyan-300" : "bg-cyan-500/35"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-zinc-500">
              <span>12 AM</span>
              <span>6 AM</span>
              <span>12 PM</span>
              <span>6 PM</span>
              <span>11 PM</span>
            </div>
          </div>
        </div>
      ),
    },
  ];

  // Only show emoji slide if there is at least one emoji
  if (stats.topEmojis.length > 0) {
    const [topEmoji, ...restEmojis] = stats.topEmojis;
    slides.push({
      id: "emojis",
      gradient: "from-fuchsia-950 via-zinc-950 to-zinc-950",
      content: (
        <div className="w-full space-y-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-fuchsia-300">
            Favorite emojis
          </p>
          <div>
            <p className="text-7xl">{topEmoji.emoji}</p>
            <p className="mt-2 text-lg font-semibold text-white">
              used {topEmoji.count.toLocaleString()} times
            </p>
          </div>
          {restEmojis.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {restEmojis.map((item) => (
                <div
                  key={item.emoji}
                  className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5"
                >
                  <span className="text-lg">{item.emoji}</span>
                  <span className="text-xs text-zinc-300">
                    {item.count.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    });
  }

  // Leaderboard / breakdown slide
  slides.push({
    id: "leaderboard",
    gradient: "from-emerald-950 via-zinc-950 to-zinc-950",
    content: (
      <div className="w-full space-y-5">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
            {stats.isGroup ? "Top voices" : "Chat breakdown"}
          </p>
          {topPerson && (
            <p className="mt-2 text-2xl font-bold text-white">
              {topPerson.name}{" "}
              <span className="text-base font-normal text-zinc-400">
                led with {topPerson.percentage}%
              </span>
            </p>
          )}
        </div>

        <div className="space-y-3 rounded-2xl bg-white/5 p-4">
          {stats.participants.slice(0, 6).map((person) => (
            <div key={person.name} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-white">
                  {person.name}
                </span>
                <span className="shrink-0 text-zinc-400">
                  {person.messageCount.toLocaleString()} · reply{" "}
                  {formatReplyTime(person.avgReplyMinutes)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${person.percentage}%` }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  className="h-full rounded-full bg-emerald-400"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  });

  // Group awards slide (group chats only)
  if (stats.isGroup && stats.awards.length > 0) {
    slides.push({
      id: "awards",
      gradient: "from-violet-950 via-zinc-950 to-zinc-950",
      content: (
        <div className="w-full space-y-5">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-300">
              Group awards
            </p>
            <p className="mt-1 text-2xl font-bold text-white">
              Who runs this chat?
            </p>
          </div>
          <div className="space-y-2.5">
            {stats.awards.map((award) => (
              <div
                key={award.title}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-xs text-violet-300">{award.title}</p>
                  <p className="truncate text-sm font-semibold text-white">
                    {award.winner}
                  </p>
                </div>
                <span className="shrink-0 text-right text-xs text-zinc-400">
                  {award.detail}
                </span>
              </div>
            ))}
          </div>
        </div>
      ),
    });
  }

  // Optional AI summary slide
  slides.push({
    id: "ai-summary",
    gradient: "from-rose-950 via-zinc-950 to-zinc-950",
    content: (
      <AiSummaryCard
        chat={chat}
        stats={stats}
        result={aiSummary}
        onResult={onAiSummary}
      />
    ),
  });

  // Outro summary card
  slides.push({
    id: "summary",
    gradient: "from-zinc-900 via-zinc-950 to-emerald-950",
    content: (
      <div className="w-full space-y-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
          Your chat snapshot
        </p>
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-white/10 bg-white/5 p-5 text-left">
          <div>
            <p className="text-xs text-zinc-400">Messages</p>
            <p className="text-xl font-bold text-white">
              {stats.totalMessages.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Streak</p>
            <p className="text-xl font-bold text-white">
              {stats.longestStreakDays} days
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Peak hour</p>
            <p className="text-base font-semibold text-white">
              {formatHour(stats.mostActiveHour)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Top emoji</p>
            <p className="text-2xl">{stats.topEmojis[0]?.emoji ?? "—"}</p>
          </div>
          {topPerson && (
            <div className="col-span-2 border-t border-white/10 pt-3">
              <p className="text-xs text-zinc-400">Top texter</p>
              <p className="truncate text-base font-semibold text-emerald-300">
                {topPerson.name} ({topPerson.percentage}%)
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          Analyze another chat
        </button>
      </div>
    ),
  });

  return slides;
}

export default function RecapDeck({ chat, stats, onClose }: RecapDeckProps) {
  const [aiSummary, setAiSummary] = useState<AiSummaryResult | null>(null);

  const slides = useMemo(
    () => buildSlides(chat, stats, aiSummary, setAiSummary, onClose),
    [chat, stats, aiSummary, onClose]
  );

  // Keep slide index and animation direction in one state object so they stay in sync
  const [nav, setNav] = useState({ index: 0, direction: 1 });
  const touchStartX = useRef<number | null>(null);

  const goNext = useCallback(() => {
    setNav((prev) =>
      prev.index < slides.length - 1
        ? { index: prev.index + 1, direction: 1 }
        : prev
    );
  }, [slides.length]);

  const goPrev = useCallback(() => {
    setNav((prev) =>
      prev.index > 0 ? { index: prev.index - 1, direction: -1 } : prev
    );
  }, []);

  // Keyboard navigation (← / → / Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, onClose]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;

    if (deltaX < -50) goNext();
    if (deltaX > 50) goPrev();
  };

  const handleTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    if (clickX < rect.width * 0.35) {
      goPrev();
    } else {
      goNext();
    }
  };

  const currentSlide = slides[nav.index];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 sm:p-4">
      <div
        onClick={handleTap}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative flex min-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-gradient-to-b ${currentSlide.gradient} px-6 pb-8 pt-5 select-none sm:min-h-[680px] sm:max-h-[90dvh] sm:max-w-sm sm:rounded-3xl sm:border sm:border-zinc-800`}
      >
        {/* Top bar: progress segments + close button */}
        <div className="z-10 space-y-3">
          <div className="flex gap-1">
            {slides.map((slide, idx) => (
              <div
                key={slide.id}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/20"
              >
                <div
                  className={`h-full rounded-full bg-white transition-all duration-300 ${
                    idx <= nav.index ? "w-full" : "w-0"
                  }`}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              {nav.index + 1} / {slides.length}
            </span>
            <button
              type="button"
              aria-label="Close recap"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white transition hover:bg-white/20"
            >
              Close
            </button>
          </div>
        </div>

        {/* Animated slide content */}
        <div className="my-auto flex w-full items-center justify-center py-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={currentSlide.id}
              initial={{ opacity: 0, x: nav.direction * 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: nav.direction * -40 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="w-full"
            >
              {currentSlide.content}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom prev/next buttons (helpful on desktop) */}
        <div className="z-10 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={nav.index === 0}
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            className="rounded-full border border-white/15 px-4 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-30"
          >
            Back
          </button>
          <button
            type="button"
            disabled={nav.index === slides.length - 1}
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            className="rounded-full bg-white/15 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-white/25 disabled:opacity-30"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
