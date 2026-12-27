import { strFromU8, unzipSync } from "fflate";

export type ExtractedChatInput =
  | { platform: "whatsapp"; rawText: string }
  | { platform: "instagram"; jsonFiles: string[] };

export async function readChatFiles(files: File[]): Promise<ExtractedChatInput> {
  if (files.length === 0) {
    throw new Error("Please select at least one chat export file.");
  }

  // Multiple files (or single .json): treat as Instagram message_*.json export
  const allJson = files.every((f) => f.name.toLowerCase().endsWith(".json"));
  if (allJson) {
    const jsonFiles = await Promise.all(files.map((f) => f.text()));
    return { platform: "instagram", jsonFiles };
  }

  if (files.length > 1) {
    throw new Error(
      "Upload either one WhatsApp file (.txt / .zip) or one or more Instagram .json files."
    );
  }

  const file = files[0];
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith(".txt")) {
    return { platform: "whatsapp", rawText: await file.text() };
  }

  if (lowerName.endsWith(".zip")) {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const entries = unzipSync(buffer);
    const paths = Object.keys(entries).filter(
      (p) => !p.toLowerCase().startsWith("__macosx/")
    );

    // Check for Instagram JSON message files first
    const jsonPaths = paths.filter((p) => /message_\d+\.json$/i.test(p));
    if (jsonPaths.length > 0) {
      const folders = new Set(
        jsonPaths.map((p) => p.slice(0, p.lastIndexOf("/") + 1))
      );
      if (folders.size > 1) {
        throw new Error(
          "This .zip contains multiple Instagram chats. Unzip it first and upload the message_*.json files from the single chat you want."
        );
      }

      const jsonFiles = jsonPaths.sort().map((p) => strFromU8(entries[p]));
      return { platform: "instagram", jsonFiles };
    }

    // Otherwise check for WhatsApp .txt export
    const txtPaths = paths.filter((p) => p.toLowerCase().endsWith(".txt"));
    if (txtPaths.length === 0) {
      throw new Error(
        "No WhatsApp .txt or Instagram message_*.json file was found inside this .zip archive."
      );
    }

    const chosenPath =
      txtPaths.find((p) => {
        const lower = p.toLowerCase();
        return lower.endsWith("_chat.txt") || lower.includes("whatsapp chat");
      }) ?? txtPaths[0];

    return { platform: "whatsapp", rawText: strFromU8(entries[chosenPath]) };
  }

  throw new Error("Unsupported file type. Upload a .txt, .zip, or .json file.");
}
