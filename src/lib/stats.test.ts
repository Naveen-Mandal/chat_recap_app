import { describe, expect, it } from "vitest";
import { computeStats } from "./stats";
import type { ParsedChat } from "./types";

function ts(year: number, month: number, day: number, hour: number, min = 0) {
  return new Date(year, month - 1, day, hour, min).getTime();
}

describe("computeStats", () => {
  it("computes counts, reply times, streaks, emojis, and awards for a group chat", () => {
    const chat: ParsedChat = {
      platform: "whatsapp",
      participants: ["Rahul", "Priya", "Aman"],
      isGroup: true,
      skippedLines: 0,
      messages: [
        { sender: "System", timestamp: ts(2026, 12, 1, 9, 0), text: "Encrypted", type: "system" },
        // Day 1
        { sender: "Rahul", timestamp: ts(2026, 12, 1, 10, 0), text: "Hey 😂😂", type: "text" },
        { sender: "Priya", timestamp: ts(2026, 12, 1, 10, 10), text: "Hello there 🔥", type: "text" },
        // Day 2 (streak = 2, >6h gap = new conversation)
        { sender: "Rahul", timestamp: ts(2026, 12, 2, 1, 30), text: "Still awake 😂", type: "text" },
        { sender: "Aman", timestamp: ts(2026, 12, 2, 1, 32), text: "<Media omitted>", type: "media" },
        // Day 3 (streak = 3)
        { sender: "Priya", timestamp: ts(2026, 12, 3, 20, 0), text: "This message was deleted", type: "deleted" },
        // Day 5 (gap breaks streak, starts new conversation)
        { sender: "Rahul", timestamp: ts(2026, 12, 5, 22, 0), text: "Back again", type: "text" },
      ],
    };

    const stats = computeStats(chat);

    expect(stats.totalMessages).toBe(6);
    expect(stats.systemMessageCount).toBe(1);
    expect(stats.totalMedia).toBe(1);
    expect(stats.totalDeleted).toBe(1);
    expect(stats.activeDays).toBe(4);

    // Streak: Dec 1–3 = 3 days
    expect(stats.longestStreakDays).toBe(3);
    expect(stats.longestStreakStart).toBe("2026-12-01");
    expect(stats.longestStreakEnd).toBe("2026-12-03");

    // Top emojis
    expect(stats.topEmojis[0]).toEqual({ emoji: "😂", count: 3 });
    expect(stats.topEmojis[1]).toEqual({ emoji: "🔥", count: 1 });

    // Top texter is Rahul (3 messages = 50%)
    expect(stats.participants[0].name).toBe("Rahul");
    expect(stats.participants[0].messageCount).toBe(3);
    expect(stats.participants[0].percentage).toBe(50);

    // Reply times: Priya replied in 10m; Aman replied in 2m
    const priya = stats.participants.find((p) => p.name === "Priya");
    const aman = stats.participants.find((p) => p.name === "Aman");
    expect(priya?.avgReplyMinutes).toBe(10);
    expect(aman?.avgReplyMinutes).toBe(2);

    // Group awards exist for group chats
    expect(stats.awards.length).toBeGreaterThan(0);
    expect(stats.awards.find((a) => a.title === "Night Owl")?.winner).toBe("Rahul");
    expect(stats.awards.find((a) => a.title === "Fastest Replier")?.winner).toBe("Aman");
    expect(stats.awards.find((a) => a.title === "Media Sharer")?.winner).toBe("Aman");
  });

  it("omits group awards for personal chats", () => {
    const chat: ParsedChat = {
      platform: "whatsapp",
      participants: ["Rahul", "Priya"],
      isGroup: false,
      skippedLines: 0,
      messages: [
        { sender: "Rahul", timestamp: ts(2026, 12, 1, 10, 0), text: "Hi", type: "text" },
        { sender: "Priya", timestamp: ts(2026, 12, 1, 10, 5), text: "Hey", type: "text" },
      ],
    };

    const stats = computeStats(chat);
    expect(stats.isGroup).toBe(false);
    expect(stats.awards).toEqual([]);
  });

  it("handles empty or system-only chats safely", () => {
    const chat: ParsedChat = {
      platform: "whatsapp",
      participants: [],
      isGroup: false,
      skippedLines: 0,
      messages: [
        { sender: "System", timestamp: ts(2026, 12, 1, 9, 0), text: "Encrypted", type: "system" },
      ],
    };

    const stats = computeStats(chat);
    expect(stats.totalMessages).toBe(0);
    expect(stats.systemMessageCount).toBe(1);
    expect(stats.longestStreakDays).toBe(0);
    expect(stats.mostActiveDay).toBeNull();
    expect(stats.topEmojis).toEqual([]);
    expect(stats.participants).toEqual([]);
  });
});
