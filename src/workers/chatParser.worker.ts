import { parseWhatsApp } from "../lib/parsers/whatsapp";
import { computeStats, type ChatStats } from "../lib/stats";
import type { ParsedChat } from "../lib/types";
import { readChatText } from "../lib/unzip";

export interface ParserWorkerResult {
  chat: ParsedChat;
  stats: ChatStats;
}

export type ParserWorkerResponse =
  | { ok: true; data: ParserWorkerResult }
  | { ok: false; error: string };

self.onmessage = async (event: MessageEvent<File>) => {
  try {
    const file = event.data;
    const lowerName = file.name.toLowerCase();

    if (lowerName.endsWith(".json")) {
      const response: ParserWorkerResponse = {
        ok: false,
        error: "Instagram JSON support will be added in Phase 5.",
      };
      self.postMessage(response);
      return;
    }

    const rawText = await readChatText(file);
    const chat = parseWhatsApp(rawText);

    if (chat.messages.length === 0) {
      const response: ParserWorkerResponse = {
        ok: false,
        error:
          "No WhatsApp messages found. Make sure you uploaded an unmodified chat export.",
      };
      self.postMessage(response);
      return;
    }

    const stats = computeStats(chat);
    const response: ParserWorkerResponse = { ok: true, data: { chat, stats } };
    self.postMessage(response);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to parse this file.";
    const response: ParserWorkerResponse = { ok: false, error: message };
    self.postMessage(response);
  }
};
