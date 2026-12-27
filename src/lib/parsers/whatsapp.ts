import type { Message, MessageType, ParsedChat } from "../types";

// Android: "27/12/26, 20:45 - Rahul: Hey!" or "12/27/2026, 8:45 pm - Rahul: Hey!"
const ANDROID_LINE_RE =
  /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap]\.?m\.?))?\s+-\s+([\s\S]*)$/i;

// iOS: "[27/12/26, 20:45:12] Rahul: Hey!" or "[12/27/2026, 8:45:12 PM] Rahul: Hey!"
const IOS_LINE_RE =
  /^\[(\d{1,2})[./-](\d{1,2})[./-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap]\.?m\.?))?\]\s+([\s\S]*)$/i;

const MEDIA_PATTERNS = [
  /^<media omitted>$/i,
  /^image omitted$/i,
  /^video omitted$/i,
  /^audio omitted$/i,
  /^sticker omitted$/i,
  /^gif omitted$/i,
  /^document omitted$/i,
  /^contact card omitted$/i,
  /^video note omitted$/i,
];

const DELETED_PATTERNS = [
  /^this message was deleted\.?$/i,
  /^you deleted this message\.?$/i,
];

interface RawHeaderMatch {
  part1: number;
  part2: number;
  year: number;
  hour: number;
  minute: number;
  second: number;
  ampm?: string;
  rest: string;
}

/** Removes invisible characters WhatsApp sometimes inserts (BOM, LRM/RLM) and normalizes narrow spaces. */
function cleanLine(line: string): string {
  return line
    .replace(/^\uFEFF/, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/[\u00a0\u202f]/g, " ");
}

function matchHeader(line: string): RawHeaderMatch | null {
  const m = ANDROID_LINE_RE.exec(line) ?? IOS_LINE_RE.exec(line);
  if (!m) return null;

  return {
    part1: Number(m[1]),
    part2: Number(m[2]),
    year: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
    second: m[6] ? Number(m[6]) : 0,
    ampm: m[7],
    rest: m[8],
  };
}

/**
 * Decides whether dates in this file are DD/MM or MM/DD.
 * If any first number > 12 → DD/MM.
 * If any second number > 12 → MM/DD.
 * Defaults to DD/MM if ambiguous.
 */
function detectDateOrder(lines: string[]): "DMY" | "MDY" {
  let sawFirstOver12 = false;
  let sawSecondOver12 = false;

  for (const rawLine of lines) {
    const header = matchHeader(cleanLine(rawLine));
    if (!header) continue;

    if (header.part1 > 12) sawFirstOver12 = true;
    if (header.part2 > 12) sawSecondOver12 = true;
  }

  if (sawSecondOver12 && !sawFirstOver12) return "MDY";
  return "DMY";
}

function toTimestamp(header: RawHeaderMatch, order: "DMY" | "MDY"): number {
  const day = order === "DMY" ? header.part1 : header.part2;
  const month = order === "DMY" ? header.part2 : header.part1;
  const fullYear = header.year < 100 ? 2000 + header.year : header.year;

  let hour = header.hour;
  if (header.ampm) {
    const lower = header.ampm.toLowerCase();
    if (lower.startsWith("p") && hour < 12) hour += 12;
    if (lower.startsWith("a") && hour === 12) hour = 0;
  }

  return new Date(
    fullYear,
    month - 1,
    day,
    hour,
    header.minute,
    header.second
  ).getTime();
}

function classifyText(text: string): MessageType {
  const trimmed = text.trim();
  if (MEDIA_PATTERNS.some((re) => re.test(trimmed))) return "media";
  if (DELETED_PATTERNS.some((re) => re.test(trimmed))) return "deleted";
  return "text";
}

export function parseWhatsApp(rawText: string): ParsedChat {
  const lines = rawText.split(/\r?\n/);
  const dateOrder = detectDateOrder(lines);

  const messages: Message[] = [];
  const participantSet = new Set<string>();
  let skippedLines = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = cleanLine(lines[i]);
    const header = matchHeader(line);

    if (header) {
      const timestamp = toTimestamp(header, dateOrder);
      const colonIdx = header.rest.indexOf(": ");

      if (colonIdx === -1) {
        // System event like "Messages and calls are end-to-end encrypted." or "Rahul added Priya"
        messages.push({
          sender: "System",
          timestamp,
          text: header.rest.trim(),
          type: "system",
        });
      } else {
        const sender = header.rest.slice(0, colonIdx).trim();
        const text = header.rest.slice(colonIdx + 2);
        participantSet.add(sender);

        messages.push({
          sender,
          timestamp,
          text,
          type: classifyText(text),
        });
      }
    } else if (messages.length > 0) {
      // Skip a single trailing empty line at the end of the file
      if (i === lines.length - 1 && line === "") continue;

      // Multi-line message: append to the previous message
      const prev = messages[messages.length - 1];
      prev.text += `\n${line}`;
    } else if (line.trim() !== "") {
      skippedLines++;
    }
  }

  const participants = Array.from(participantSet);

  return {
    platform: "whatsapp",
    messages,
    participants,
    isGroup: participants.length > 2,
    skippedLines,
  };
}
