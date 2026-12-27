import { strFromU8, unzipSync } from "fflate";

export async function readChatText(file: File): Promise<string> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith(".txt")) {
    return file.text();
  }

  if (lowerName.endsWith(".zip")) {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const entries = unzipSync(buffer);

    // Ignore macOS metadata folder and keep only .txt files
    const txtPaths = Object.keys(entries).filter((path) => {
      const lower = path.toLowerCase();
      return !lower.startsWith("__macosx/") && lower.endsWith(".txt");
    });

    if (txtPaths.length === 0) {
      throw new Error("No .txt chat file was found inside this .zip archive.");
    }

    // Prefer WhatsApp's standard filenames if there are multiple .txt files
    const chosenPath =
      txtPaths.find((p) => {
        const lower = p.toLowerCase();
        return lower.endsWith("_chat.txt") || lower.includes("whatsapp chat");
      }) ?? txtPaths[0];

    return strFromU8(entries[chosenPath]);
  }

  throw new Error("Unsupported file type. Please upload a .txt or .zip file.");
}
