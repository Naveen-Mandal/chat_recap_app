import { describe, expect, it } from "vitest";
import {
  buildAiSample,
  buildAliasMaps,
  maskText,
  unmaskSummary,
} from "./aiSample";
import { computeStats } from "./stats";
import type { ParsedChat } from "./types";

describe("maskText & unmaskSummary", () => {
  it("masks names, phones, emails, and links without mangling normal words", () => {
    const { aliasMap, reverseAliasMap } = buildAliasMaps([
      "Rahul Sharma",
      "Ram",
    ]);

    const raw =
      "Hey Rahul Sharma, call +91 98765 43210 or email test@example.com or check https://example.com — nice program!";
    const masked = maskText(raw, aliasMap);

    expect(masked).not.toContain("Rahul");
    expect(masked).not.toContain("98765");
    expect(masked).not.toContain("test@example.com");
    expect(masked).not.toContain("https://example.com");
    expect(masked).toContain("Person A");
    expect(masked).toContain("[PHONE]");
    expect(masked).toContain("[EMAIL]");
    expect(masked).toContain("[LINK]");
    // "program" must NOT be turned into "progPerson B"
    expect(masked).toContain("program");

    const unmasked = unmaskSummary(
      {
        vibe: "Fun crew",
        summary: "Person A keeps sending links.",
        highlights: ["Person B cracked a joke"],
        awards: [{ title: "MVP", winner: "Person A", reason: "Always online" }],
      },
      reverseAliasMap
    );

    expect(unmasked.summary).toContain("Rahul Sharma");
    expect(unmasked.highlights[0]).toContain("Ram");
    expect(unmasked.awards[0].winner).toBe("Rahul Sharma");
  });
});

describe("buildAiSample", () => {
  it("prioritizes reacted Instagram messages with surrounding context", () => {
    const base = new Date(2026, 11, 1, 20, 0).getTime();
    const chat: ParsedChat = {
      platform: "instagram",
      participants: ["Rahul", "Priya"],
      isGroup: false,
      skippedLines: 0,
      messages: [
        { sender: "Rahul", timestamp: base, text: "Setup line", type: "text" },
        {
          sender: "Priya",
          timestamp: base + 1000,
          text: "Punchline joke",
          type: "text",
          reactionCount: 5,
        },
        { sender: "Rahul", timestamp: base + 2000, text: "Hahaha", type: "text" },
        {
          sender: "Priya",
          timestamp: base + 86_400_000,
          text: "Call me 9876543210",
          type: "text",
        },
      ],
    };

    const stats = computeStats(chat);
    const { payload, sampledMessageCount } = buildAiSample(chat, stats);
    const combined = payload.snippets.join("\n");

    expect(sampledMessageCount).toBeGreaterThan(0);
    expect(combined).toContain("Setup line");
    expect(combined).toContain("Punchline joke");
    expect(combined).toContain("[5 reactions]");
    expect(combined).not.toContain("Rahul");
    expect(combined).not.toContain("Priya");
    expect(combined).not.toContain("9876543210");
  });
});
