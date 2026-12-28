import type { Message, MessageType, ParsedChat } from "../types";

interface InstagramParticipant {
  name?: string;
}

interface InstagramRawMessage {
  sender_name?: string;
  timestamp_ms?: number;
  content?: string;
  photos?: unknown[];
  videos?: unknown[];
  audio_files?: unknown[];
  gifs?: unknown[];
  sticker?: unknown;
  share?: unknown;
  call_duration?: number;
  is_unsent?: boolean;
  reactions?: unknown[];
}

interface InstagramExportFile {
  participants?: InstagramParticipant[];
  messages?: InstagramRawMessage[];
}

const utf8Decoder = new TextDecoder("utf-8", { fatal: false });

/**
 * Fixes Meta/Instagram's JSON encoding bug where UTF-8 bytes are stored
 * as Latin-1 characters (browser equivalent of Java's
 * `new String(s.getBytes(ISO_8859_1), UTF_8)`).
 *
 * If the string already contains any character > 0xFF (real Unicode),
 * it is returned untouched so clean UTF-8 files are never corrupted.
 */
export function fixInstagramEncoding(input: string): string {
  const bytes = new Uint8Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code > 0xff) {
      return input;
    }
    bytes[i] = code;
  }
  return utf8Decoder.decode(bytes);
}

function classifyInstagramMessage(raw: InstagramRawMessage): {
  type: MessageType;
  text: string;
} {
  const content = raw.content ? fixInstagramEncoding(raw.content) : "";

  if (raw.is_unsent) {
    return { type: "deleted", text: content || "Message unsent" };
  }

  if (typeof raw.call_duration === "number") {
    return { type: "system", text: content || "Call" };
  }

  const hasMedia =
    Boolean(raw.photos?.length) ||
    Boolean(raw.videos?.length) ||
    Boolean(raw.audio_files?.length) ||
    Boolean(raw.gifs?.length) ||
    Boolean(raw.sticker) ||
    Boolean(raw.share);

  if (hasMedia) {
    return { type: "media", text: content || "[Media]" };
  }

  return { type: "text", text: content };
}

export function parseInstagramFiles(jsonStrings: string[]): ParsedChat {
  if (jsonStrings.length === 0) {
    throw new Error("No Instagram JSON files were provided.");
  }

  const participantSet = new Set<string>();
  const senderSet = new Set<string>();
  const seenKeys = new Set<string>();
  const messages: Message[] = [];

  for (const rawJson of jsonStrings) {
    let parsed: InstagramExportFile;
    try {
      parsed = JSON.parse(rawJson) as InstagramExportFile;
    } catch {
      throw new Error(
        "Could not read JSON file. Make sure you uploaded an unmodified Instagram message_*.json export."
      );
    }

    if (!parsed || !Array.isArray(parsed.messages)) {
      throw new Error(
        "This JSON file doesn't look like an Instagram messages export (missing 'messages' list)."
      );
    }

    if (Array.isArray(parsed.participants)) {
      for (const p of parsed.participants) {
        if (typeof p?.name === "string" && p.name.trim()) {
          participantSet.add(fixInstagramEncoding(p.name.trim()));
        }
      }
    }

    for (const rawMsg of parsed.messages) {
      if (typeof rawMsg.timestamp_ms !== "number") continue;

      const sender = rawMsg.sender_name
        ? fixInstagramEncoding(rawMsg.sender_name.trim())
        : "Unknown";
      const { type, text } = classifyInstagramMessage(rawMsg);

      // Avoid duplicate messages if the user selects the same file twice
      const dedupeKey = `${sender}|${rawMsg.timestamp_ms}|${type}|${text}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      if (type !== "system") {
        senderSet.add(sender);
      }

      const reactionCount = Array.isArray(rawMsg.reactions)
        ? rawMsg.reactions.length
        : 0;

      messages.push({
        sender: type === "system" ? "System" : sender,
        timestamp: rawMsg.timestamp_ms,
        text,
        type,
        ...(reactionCount > 0 ? { reactionCount } : {}),
      });
    }
  }

  // Instagram stores messages newest-first; sort oldest-first to match WhatsApp
  messages.sort((a, b) => a.timestamp - b.timestamp);

  const participants =
    participantSet.size > 0
      ? Array.from(participantSet)
      : Array.from(senderSet);

  return {
    platform: "instagram",
    messages,
    participants,
    isGroup: participants.length > 2,
    skippedLines: 0,
  };
}
