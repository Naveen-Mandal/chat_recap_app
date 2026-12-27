import { describe, expect, it } from "vitest";
import { computeStats } from "../stats";
import { fixInstagramEncoding, parseInstagramFiles } from "./instagram";

describe("fixInstagramEncoding", () => {
  it("decodes Meta Latin-1 garbled emojis and Hindi text", () => {
    expect(fixInstagramEncoding("\u00f0\u009f\u0098\u0082")).toBe("😂");
    expect(
      fixInstagramEncoding(
        "\u00e0\u00a4\u00a8\u00e0\u00a4\u00ae\u00e0\u00a4\u00b8\u00e0\u00a5\u008d\u00e0\u00a4\u00a4\u00e0\u00a5\u0087"
      )
    ).toBe("नमस्ते");
  });

  it("leaves already-valid Unicode strings untouched", () => {
    expect(fixInstagramEncoding("Hello 😂 नमस्ते")).toBe("Hello 😂 नमस्ते");
  });
});

describe("parseInstagramFiles", () => {
  it("merges multiple files, sorts chronologically, deduplicates, and classifies types", () => {
    const file1 = JSON.stringify({
      participants: [{ name: "Rahul" }, { name: "Priya" }, { name: "Aman" }],
      messages: [
        // Newest-first in Instagram exports
        {
          sender_name: "Aman",
          timestamp_ms: 1735312300000,
          content: "Sent a photo",
          photos: [{ uri: "img.jpg" }],
        },
        {
          sender_name: "Priya",
          timestamp_ms: 1735312200000,
          is_unsent: true,
        },
      ],
    });

    const file2 = JSON.stringify({
      participants: [{ name: "Rahul" }, { name: "Priya" }, { name: "Aman" }],
      messages: [
        // Intentional duplicate to test deduplication
        {
          sender_name: "Priya",
          timestamp_ms: 1735312200000,
          is_unsent: true,
        },
        {
          sender_name: "Rahul",
          timestamp_ms: 1735312100000,
          content: "Hey \u00f0\u009f\u0098\u0082",
        },
        {
          sender_name: "Rahul",
          timestamp_ms: 1735312000000,
          content: "Rahul started a video chat",
          call_duration: 120,
        },
      ],
    });

    const chat = parseInstagramFiles([file1, file2]);

    expect(chat.platform).toBe("instagram");
    expect(chat.isGroup).toBe(true);
    expect(chat.participants).toEqual(["Rahul", "Priya", "Aman"]);
    expect(chat.messages).toHaveLength(4);

    // Sorted oldest → newest
    expect(chat.messages[0].type).toBe("system");
    expect(chat.messages[1].text).toBe("Hey 😂");
    expect(chat.messages[2].type).toBe("deleted");
    expect(chat.messages[3].type).toBe("media");

    // Reuses computeStats with zero changes
    const stats = computeStats(chat);
    expect(stats.totalMessages).toBe(3);
    expect(stats.topEmojis[0]).toEqual({ emoji: "😂", count: 1 });
  });

  it("throws a helpful error for invalid JSON", () => {
    expect(() => parseInstagramFiles(["not valid json"])).toThrow(
      /Could not read JSON file/
    );
  });
});
