import { parseInstagramFiles } from "../lib/parsers/instagram";
import { parseWhatsApp } from "../lib/parsers/whatsapp";
import { computeStats, type ChatStats } from "../lib/stats";
import type { ParsedChat } from "../lib/types";
import { readChatFiles } from "../lib/unzip";

export interface ParserWorkerResult {
  chat: ParsedChat;
  stats: ChatStats;
}

export type ParserWorkerResponse =
  | { ok: true; data: ParserWorkerResult }
  | { ok: false; error: string };

self.onmessage = async (event: MessageEvent<File[]>) => {
  try {
    const files = event.data;
    const extracted = await readChatFiles(files);

    const chat =
      extracted.platform === "instagram"
        ? parseInstagramFiles(extracted.jsonFiles)
        : parseWhatsApp(extracted.rawText);

    if (chat.messages.length === 0) {
      const response: ParserWorkerResponse = {
        ok: false,
        error:
          "No messages found. Make sure you uploaded an unmodified chat export.",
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
