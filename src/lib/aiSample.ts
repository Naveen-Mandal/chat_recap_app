import type { ChatStats } from "./stats";
import type { Message, ParsedChat } from "./types";

const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const MAX_LINES = 120;
const MAX_CHARS = 10_000;

export interface AiSummaryPayload {
  platform: "whatsapp" | "instagram";
  isGroup: boolean;
  context: string;
  snippets: string[];
}

export interface AiAward {
  title: string;
  winner: string;
  reason: string;
}

export interface AiSummaryResult {
  vibe: string;
  summary: string;
  highlights: string[];
  awards: AiAward[];
}

export interface BuiltAiSample {
  payload: AiSummaryPayload;
  /** Maps "Person A" → real participant name for local browser unmasking */
  reverseAliasMap: Record<string, string>;
  sampledMessageCount: number;
}

const URL_RE = /\bhttps?:\/\/\S+|\bwww\.\S+/gi;
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function aliasForIndex(index: number): string {
  if (index < 26) {
    return `Person ${String.fromCharCode(65 + index)}`;
  }
  return `Person ${index + 1}`;
}

export function buildAliasMaps(participants: string[]): {
  aliasMap: Map<string, string>;
  reverseAliasMap: Record<string, string>;
} {
  const aliasMap = new Map<string, string>();
  const reverseAliasMap: Record<string, string> = {};

  participants.forEach((name, idx) => {
    const alias = aliasForIndex(idx);
    aliasMap.set(name, alias);
    reverseAliasMap[alias] = name;
  });

  return { aliasMap, reverseAliasMap };
}

/**
 * Replaces URLs, emails, phone numbers, and participant names
 * (full names and first names) with safe placeholders.
 */
export function maskText(text: string, aliasMap: Map<string, string>): string {
  let masked = text
    .replace(URL_RE, "[LINK]")
    .replace(EMAIL_RE, "[EMAIL]")
    .replace(PHONE_RE, "[PHONE]");

  // Build replacement pairs: full name + first name (min 3 chars to avoid false matches)
  const replacements: Array<{ needle: string; alias: string }> = [];
  for (const [name, alias] of aliasMap.entries()) {
    const trimmed = name.trim();
    if (trimmed) {
      replacements.push({ needle: trimmed, alias });
    }
    const firstWord = trimmed.split(/\s+/)[0];
    if (firstWord && firstWord !== trimmed && firstWord.length >= 3) {
      replacements.push({ needle: firstWord, alias });
    }
  }

  // Replace longer names first so "Rahul Sharma" is matched before "Rahul"
  replacements.sort((a, b) => b.needle.length - a.needle.length);

  for (const { needle, alias } of replacements) {
    const re = new RegExp(`\\b${escapeRegExp(needle)}\\b`, "gi");
    masked = masked.replace(re, alias);
  }

  return masked;
}

/** Restores "Person A" placeholders back to real names strictly inside the browser. */
export function unmaskText(
  text: string,
  reverseAliasMap: Record<string, string>
): string {
  let out = text;
  const aliases = Object.keys(reverseAliasMap).sort(
    (a, b) => b.length - a.length
  );

  for (const alias of aliases) {
    const re = new RegExp(`\\b${escapeRegExp(alias)}\\b`, "g");
    out = out.replace(re, reverseAliasMap[alias]);
  }
  return out;
}

export function unmaskSummary(
  result: AiSummaryResult,
  reverseAliasMap: Record<string, string>
): AiSummaryResult {
  return {
    vibe: unmaskText(result.vibe, reverseAliasMap),
    summary: unmaskText(result.summary, reverseAliasMap),
    highlights: result.highlights.map((h) => unmaskText(h, reverseAliasMap)),
    awards: result.awards.map((award) => ({
      title: unmaskText(award.title, reverseAliasMap),
      winner: unmaskText(award.winner, reverseAliasMap),
      reason: unmaskText(award.reason, reverseAliasMap),
    })),
  };
}

function addRange(
  set: Set<number>,
  start: number,
  end: number,
  maxLen: number
) {
  const from = Math.max(0, start);
  const to = Math.min(maxLen - 1, end);
  for (let i = from; i <= to; i++) {
    set.add(i);
  }
}

/** Finds up to 2 non-overlapping 30-minute windows with the highest message count. */
function findTopBurstRanges(
  messages: Message[],
  maxBursts = 2,
  maxPerBurst = 18
): Array<[number, number]> {
  if (messages.length === 0) return [];

  const windows: Array<{ start: number; end: number; count: number }> = [];
  let right = 0;

  for (let left = 0; left < messages.length; left++) {
    while (
      right < messages.length &&
      messages[right].timestamp - messages[left].timestamp <= THIRTY_MINUTES_MS
    ) {
      right++;
    }
    windows.push({ start: left, end: right - 1, count: right - left });
  }

  windows.sort((a, b) => b.count - a.count);

  const picked: Array<[number, number]> = [];
  for (const win of windows) {
    if (picked.length >= maxBursts) break;
    if (win.count < 4) break;

    const overlaps = picked.some(([s, e]) => win.start <= e && win.end >= s);
    if (overlaps) continue;

    // Keep at most maxPerBurst messages from the center of the burst
    const len = win.end - win.start + 1;
    if (len <= maxPerBurst) {
      picked.push([win.start, win.end]);
    } else {
      const center = Math.floor((win.start + win.end) / 2);
      const half = Math.floor(maxPerBurst / 2);
      picked.push([center - half, center - half + maxPerBurst - 1]);
    }
  }

  return picked;
}

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

export function buildAiSample(
  chat: ParsedChat,
  stats: ChatStats
): BuiltAiSample {
  const { aliasMap, reverseAliasMap } = buildAliasMaps(chat.participants);

  // Keep only non-system, non-deleted messages sorted chronologically
  const humanMessages = chat.messages
    .filter((m) => m.type === "text" || m.type === "media")
    .sort((a, b) => a.timestamp - b.timestamp);

  const selectedIndices = new Set<number>();

  // Bucket 2: Top-reacted moments (Instagram only) with ± surrounding context
  const reacted = humanMessages
    .map((msg, idx) => ({ idx, count: msg.reactionCount ?? 0 }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  for (const item of reacted) {
    addRange(selectedIndices, item.idx - 2, item.idx + 1, humanMessages.length);
  }

  // Bucket 3: Busiest 30-minute conversation bursts (WhatsApp + Instagram)
  for (const [start, end] of findTopBurstRanges(humanMessages, 2, 18)) {
    addRange(selectedIndices, start, end, humanMessages.length);
  }

  // Bucket 4: Timeline spread (early / middle / recent)
  if (humanMessages.length > 0) {
    const slicePositions = [0.1, 0.5, 0.9];
    for (const ratio of slicePositions) {
      const center = Math.floor((humanMessages.length - 1) * ratio);
      addRange(selectedIndices, center - 3, center + 4, humanMessages.length);
    }
  }

  // Group contiguous indices into snippet blocks while enforcing MAX_LINES & MAX_CHARS
  const sortedIndices = Array.from(selectedIndices).sort((a, b) => a - b);
  const snippets: string[] = [];
  let currentBlock: string[] = [];
  let prevIdx = -1;
  let totalLines = 0;
  let totalChars = 0;

  for (const idx of sortedIndices) {
    if (totalLines >= MAX_LINES || totalChars >= MAX_CHARS) break;

    const msg = humanMessages[idx];
    const senderAlias = aliasMap.get(msg.sender) ?? "Person ?";
    const rawText =
      msg.type === "media"
        ? "[sent media]"
        : msg.text.replace(/\s+/g, " ").trim().slice(0, 220);

    if (!rawText) continue;

    const reactionTag =
      msg.reactionCount && msg.reactionCount > 0
        ? ` [${msg.reactionCount} reactions]`
        : "";
    const monthLabel = new Date(msg.timestamp).toLocaleDateString(undefined, {
      month: "short",
      year: "numeric",
    });
    const line = `[${monthLabel}] ${senderAlias}: ${maskText(rawText, aliasMap)}${reactionTag}`;

    if (totalChars + line.length > MAX_CHARS) break;

    if (prevIdx !== -1 && idx !== prevIdx + 1 && currentBlock.length > 0) {
      snippets.push(currentBlock.join("\n"));
      currentBlock = [];
    }

    currentBlock.push(line);
    prevIdx = idx;
    totalLines++;
    totalChars += line.length;
  }

  if (currentBlock.length > 0) {
    snippets.push(currentBlock.join("\n"));
  }

  // Bucket 1: Compact masked stats context
  const topEmojis = stats.topEmojis
    .slice(0, 5)
    .map((e) => `${e.emoji}(${e.count})`)
    .join(" ");
  const participantSummary = stats.participants
    .slice(0, 8)
    .map((p) => {
      const alias = aliasMap.get(p.name) ?? "Person ?";
      const reply =
        p.avgReplyMinutes !== null
          ? `${Math.round(p.avgReplyMinutes)}m avg reply`
          : "no reply avg";
      return `${alias}: ${p.percentage}% msgs, ${p.nightMessages} late-night, ${reply}`;
    })
    .join("; ");

  const contextLines = [
    `Platform: ${chat.platform}`,
    `Type: ${chat.isGroup ? "Group chat" : "Personal chat"}`,
    `Total messages: ${stats.totalMessages}`,
    `Active days: ${stats.activeDays}`,
    `Longest streak: ${stats.longestStreakDays} days`,
    `Peak hour: ${formatHour(stats.mostActiveHour)}`,
    topEmojis ? `Top emojis: ${topEmojis}` : "",
    participantSummary ? `Participants: ${participantSummary}` : "",
  ].filter(Boolean);

  return {
    payload: {
      platform: chat.platform,
      isGroup: chat.isGroup,
      context: contextLines.join("\n"),
      snippets,
    },
    reverseAliasMap,
    sampledMessageCount: totalLines,
  };
}
