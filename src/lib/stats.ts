import type { Message, ParsedChat } from "./types";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface ParticipantStat {
  name: string;
  messageCount: number;
  /** 0–100 rounded to 1 decimal place */
  percentage: number;
  wordCount: number;
  avgWordsPerMessage: number;
  mediaCount: number;
  deletedCount: number;
  conversationStarts: number;
  /** Average reply time in minutes, or null if no replies were measured */
  avgReplyMinutes: number | null;
  /** Messages sent between 12:00 AM and 4:59 AM */
  nightMessages: number;
}

export interface DayCount {
  /** Local date formatted as YYYY-MM-DD */
  date: string;
  count: number;
}

export interface EmojiCount {
  emoji: string;
  count: number;
}

export interface GroupAward {
  title: string;
  winner: string;
  detail: string;
}

export interface ChatStats {
  isGroup: boolean;
  totalMessages: number;
  systemMessageCount: number;
  totalWords: number;
  totalMedia: number;
  totalDeleted: number;
  firstMessageAt: number | null;
  lastMessageAt: number | null;
  activeDays: number;
  longestStreakDays: number;
  longestStreakStart: string | null;
  longestStreakEnd: string | null;
  /** 24 buckets: index 0 = 12 AM, index 23 = 11 PM */
  hourlyActivity: number[];
  mostActiveHour: number;
  /** 7 buckets: index 0 = Sunday, index 6 = Saturday */
  weekdayActivity: number[];
  mostActiveWeekday: number;
  mostActiveDay: DayCount | null;
  topEmojis: EmojiCount[];
  /** Sorted by messageCount descending */
  participants: ParticipantStat[];
  /** Empty for personal chats */
  awards: GroupAward[];
}

interface ParticipantAccumulator {
  name: string;
  messageCount: number;
  wordCount: number;
  mediaCount: number;
  deletedCount: number;
  conversationStarts: number;
  replyTimeTotalMs: number;
  replyCount: number;
  nightMessages: number;
}

const EMOJI_RE = /\p{Extended_Pictographic}/u;
const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function toLocalDateKey(timestamp: number): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Converts "YYYY-MM-DD" to UTC midnight ms so DST changes never distort day differences. */
function dateKeyToUtcMs(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function extractEmojis(text: string): string[] {
  const emojis: string[] = [];

  if (segmenter) {
    for (const part of segmenter.segment(text)) {
      if (EMOJI_RE.test(part.segment)) {
        emojis.push(part.segment);
      }
    }
    return emojis;
  }

  // Fallback for older environments without Intl.Segmenter
  const matches = text.match(/\p{Extended_Pictographic}/gu);
  return matches ?? [];
}

function findMaxIndex(values: number[]): number {
  let maxIdx = 0;
  for (let i = 1; i < values.length; i++) {
    if (values[i] > values[maxIdx]) maxIdx = i;
  }
  return maxIdx;
}

function computeLongestStreak(sortedDateKeys: string[]): {
  days: number;
  start: string | null;
  end: string | null;
} {
  if (sortedDateKeys.length === 0) {
    return { days: 0, start: null, end: null };
  }

  let bestDays = 1;
  let bestStart = sortedDateKeys[0];
  let bestEnd = sortedDateKeys[0];

  let currDays = 1;
  let currStart = sortedDateKeys[0];

  for (let i = 1; i < sortedDateKeys.length; i++) {
    const prevMs = dateKeyToUtcMs(sortedDateKeys[i - 1]);
    const currMs = dateKeyToUtcMs(sortedDateKeys[i]);
    const diffDays = Math.round((currMs - prevMs) / ONE_DAY_MS);

    if (diffDays === 1) {
      currDays++;
    } else {
      currDays = 1;
      currStart = sortedDateKeys[i];
    }

    if (currDays > bestDays) {
      bestDays = currDays;
      bestStart = currStart;
      bestEnd = sortedDateKeys[i];
    }
  }

  return { days: bestDays, start: bestStart, end: bestEnd };
}

function formatReplyMinutes(minutes: number): string {
  if (minutes < 1) return "< 1 min avg";
  if (minutes < 60) return `${Math.round(minutes)} min avg`;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return mins > 0 ? `${hrs}h ${mins}m avg` : `${hrs}h avg`;
}

function buildGroupAwards(participants: ParticipantStat[]): GroupAward[] {
  if (participants.length === 0) return [];
  const awards: GroupAward[] = [];

  const topTexter = participants[0];
  if (topTexter.messageCount > 0) {
    awards.push({
      title: "Top Texter",
      winner: topTexter.name,
      detail: `${topTexter.messageCount.toLocaleString()} messages`,
    });
  }

  const nightOwl = [...participants].sort(
    (a, b) => b.nightMessages - a.nightMessages
  )[0];
  if (nightOwl.nightMessages > 0) {
    awards.push({
      title: "Night Owl",
      winner: nightOwl.name,
      detail: `${nightOwl.nightMessages.toLocaleString()} late-night texts`,
    });
  }

  const withReplies = participants.filter((p) => p.avgReplyMinutes !== null);
  if (withReplies.length > 0) {
    const fastest = withReplies.sort(
      (a, b) => (a.avgReplyMinutes ?? Infinity) - (b.avgReplyMinutes ?? Infinity)
    )[0];
    if (fastest.avgReplyMinutes !== null) {
      awards.push({
        title: "Fastest Replier",
        winner: fastest.name,
        detail: formatReplyMinutes(fastest.avgReplyMinutes),
      });
    }
  }

  const starter = [...participants].sort(
    (a, b) => b.conversationStarts - a.conversationStarts
  )[0];
  if (starter.conversationStarts > 0) {
    awards.push({
      title: "Conversation Starter",
      winner: starter.name,
      detail: `${starter.conversationStarts.toLocaleString()} chats started`,
    });
  }

  const mediaSharer = [...participants].sort(
    (a, b) => b.mediaCount - a.mediaCount
  )[0];
  if (mediaSharer.mediaCount > 0) {
    awards.push({
      title: "Media Sharer",
      winner: mediaSharer.name,
      detail: `${mediaSharer.mediaCount.toLocaleString()} media items`,
    });
  }

  return awards;
}

function getOrCreateAcc(
  map: Map<string, ParticipantAccumulator>,
  name: string
): ParticipantAccumulator {
  let acc = map.get(name);
  if (!acc) {
    acc = {
      name,
      messageCount: 0,
      wordCount: 0,
      mediaCount: 0,
      deletedCount: 0,
      conversationStarts: 0,
      replyTimeTotalMs: 0,
      replyCount: 0,
      nightMessages: 0,
    };
    map.set(name, acc);
  }
  return acc;
}

export function computeStats(chat: ParsedChat): ChatStats {
  const humanMessages: Message[] = [];
  let systemMessageCount = 0;

  for (const msg of chat.messages) {
    if (msg.type === "system") {
      systemMessageCount++;
    } else {
      humanMessages.push(msg);
    }
  }

  // Sort defensively by timestamp so multi-file merges always behave accurately
  humanMessages.sort((a, b) => a.timestamp - b.timestamp);

  const hourlyActivity = Array<number>(24).fill(0);
  const weekdayActivity = Array<number>(7).fill(0);
  const dayCounts = new Map<string, number>();
  const emojiCounts = new Map<string, number>();
  const participantMap = new Map<string, ParticipantAccumulator>();

  let totalWords = 0;
  let totalMedia = 0;
  let totalDeleted = 0;

  let prevMsg: Message | null = null;

  for (const msg of humanMessages) {
    const acc = getOrCreateAcc(participantMap, msg.sender);
    acc.messageCount++;

    const date = new Date(msg.timestamp);
    const hour = date.getHours();
    const weekday = date.getDay();

    hourlyActivity[hour]++;
    weekdayActivity[weekday]++;

    if (hour >= 0 && hour <= 4) {
      acc.nightMessages++;
    }

    const dayKey = toLocalDateKey(msg.timestamp);
    dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1);

    if (msg.type === "media") {
      acc.mediaCount++;
      totalMedia++;
    } else if (msg.type === "deleted") {
      acc.deletedCount++;
      totalDeleted++;
    } else {
      const words = countWords(msg.text);
      acc.wordCount += words;
      totalWords += words;

      for (const emoji of extractEmojis(msg.text)) {
        emojiCounts.set(emoji, (emojiCounts.get(emoji) ?? 0) + 1);
      }
    }

    // Conversation start & reply time (6-hour gap defines a new conversation)
    if (!prevMsg) {
      acc.conversationStarts++;
    } else {
      const gapMs = msg.timestamp - prevMsg.timestamp;
      if (gapMs >= SIX_HOURS_MS) {
        acc.conversationStarts++;
      } else if (gapMs >= 0 && msg.sender !== prevMsg.sender) {
        acc.replyTimeTotalMs += gapMs;
        acc.replyCount++;
      }
    }

    prevMsg = msg;
  }

  const totalMessages = humanMessages.length;

  const participants: ParticipantStat[] = Array.from(participantMap.values())
    .map((acc) => ({
      name: acc.name,
      messageCount: acc.messageCount,
      percentage:
        totalMessages > 0
          ? Math.round((acc.messageCount / totalMessages) * 1000) / 10
          : 0,
      wordCount: acc.wordCount,
      avgWordsPerMessage:
        acc.messageCount > 0
          ? Math.round((acc.wordCount / acc.messageCount) * 10) / 10
          : 0,
      mediaCount: acc.mediaCount,
      deletedCount: acc.deletedCount,
      conversationStarts: acc.conversationStarts,
      avgReplyMinutes:
        acc.replyCount > 0
          ? Math.round((acc.replyTimeTotalMs / acc.replyCount / 60000) * 10) / 10
          : null,
      nightMessages: acc.nightMessages,
    }))
    .sort((a, b) => b.messageCount - a.messageCount);

  const sortedDateKeys = Array.from(dayCounts.keys()).sort();
  const streak = computeLongestStreak(sortedDateKeys);

  let mostActiveDay: DayCount | null = null;
  for (const [date, count] of dayCounts.entries()) {
    if (!mostActiveDay || count > mostActiveDay.count) {
      mostActiveDay = { date, count };
    }
  }

  const topEmojis: EmojiCount[] = Array.from(emojiCounts.entries())
    .map(([emoji, count]) => ({ emoji, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    isGroup: chat.isGroup,
    totalMessages,
    systemMessageCount,
    totalWords,
    totalMedia,
    totalDeleted,
    firstMessageAt: totalMessages > 0 ? humanMessages[0].timestamp : null,
    lastMessageAt:
      totalMessages > 0 ? humanMessages[totalMessages - 1].timestamp : null,
    activeDays: sortedDateKeys.length,
    longestStreakDays: streak.days,
    longestStreakStart: streak.start,
    longestStreakEnd: streak.end,
    hourlyActivity,
    mostActiveHour: findMaxIndex(hourlyActivity),
    weekdayActivity,
    mostActiveWeekday: findMaxIndex(weekdayActivity),
    mostActiveDay,
    topEmojis,
    participants,
    awards: chat.isGroup ? buildGroupAwards(participants) : [],
  };
}
