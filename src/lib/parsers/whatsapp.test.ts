import { describe, expect, it } from "vitest";
import { parseWhatsApp } from "./whatsapp";

describe("parseWhatsApp", () => {
  it("parses Android 24h messages, system, media, deleted, and multi-line text", () => {
    const sample = [
      "27/12/26, 20:45 - Messages and calls are end-to-end encrypted.",
      "27/12/26, 20:46 - Rahul: Hey everyone!",
      "Are we meeting at 9?",
      "27/12/26, 20:47 - Priya: <Media omitted>",
      "27/12/26, 20:48 - Aman: This message was deleted",
      "27/12/26, 20:49 - Rahul added Sneha",
      "",
    ].join("\n");

    const result = parseWhatsApp(sample);

    expect(result.messages).toHaveLength(5);
    expect(result.messages[0].type).toBe("system");
    expect(result.messages[1].sender).toBe("Rahul");
    expect(result.messages[1].text).toBe("Hey everyone!\nAre we meeting at 9?");
    expect(result.messages[2].type).toBe("media");
    expect(result.messages[3].type).toBe("deleted");
    expect(result.messages[4].type).toBe("system");
    expect(result.participants).toEqual(["Rahul", "Priya", "Aman"]);
    expect(result.isGroup).toBe(true);
  });

  it("handles Android 12h format with narrow no-break space before am/pm", () => {
    const sample = [
      "12/27/2026, 12:05\u202fam - Rahul: Midnight text",
      "12/27/2026, 8:30\u202fpm - Priya: Evening text",
    ].join("\n");

    const result = parseWhatsApp(sample);

    expect(result.messages).toHaveLength(2);

    const firstDate = new Date(result.messages[0].timestamp);
    expect(firstDate.getFullYear()).toBe(2026);
    expect(firstDate.getMonth()).toBe(11); // December (0-indexed)
    expect(firstDate.getDate()).toBe(27);
    expect(firstDate.getHours()).toBe(0);

    const secondDate = new Date(result.messages[1].timestamp);
    expect(secondDate.getHours()).toBe(20);
    expect(secondDate.getMinutes()).toBe(30);
    expect(result.isGroup).toBe(false);
  });

  it("handles iOS bracket format with invisible LRM characters", () => {
    const sample = [
      "[27/12/26, 9:15:30 PM] Rahul: Hello from iPhone",
      "\u200e[27/12/26, 9:16:05 PM] Priya: \u200eimage omitted",
    ].join("\n");

    const result = parseWhatsApp(sample);

    expect(result.messages).toHaveLength(2);
    expect(result.messages[0].text).toBe("Hello from iPhone");
    expect(result.messages[1].sender).toBe("Priya");
    expect(result.messages[1].type).toBe("media");
  });

  it("keeps colons inside message text intact", () => {
    const sample = "27/12/26, 14:00 - Rahul: Meeting time: 5: 30 pm";
    const result = parseWhatsApp(sample);

    expect(result.messages[0].sender).toBe("Rahul");
    expect(result.messages[0].text).toBe("Meeting time: 5: 30 pm");
  });
});
