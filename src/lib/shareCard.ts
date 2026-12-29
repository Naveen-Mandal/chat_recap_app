import { toPng } from "html-to-image";

const DEFAULT_FILENAME = "chat-recap.png";

async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: "image/png" });
}

function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  link.click();
}

export async function downloadCardAsPng(
  element: HTMLElement,
  filename = DEFAULT_FILENAME
): Promise<void> {
  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: "#09090b",
  });
  triggerDownload(dataUrl, filename);
}

/**
 * Shares the card via the native share sheet on supported mobile browsers.
 * Falls back to downloading the PNG on desktop or unsupported browsers.
 * Returns "shared" or "downloaded" (or "cancelled" if the user closed the sheet).
 */
export async function shareCardAsPng(
  element: HTMLElement,
  filename = DEFAULT_FILENAME
): Promise<"shared" | "downloaded" | "cancelled"> {
  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: "#09090b",
  });

  if (typeof navigator !== "undefined" && navigator.share && navigator.canShare) {
    const file = await dataUrlToFile(dataUrl, filename);
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: "My Chat Recap",
          files: [file],
        });
        return "shared";
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return "cancelled";
        }
        // Fall back to download if share fails for another reason
      }
    }
  }

  triggerDownload(dataUrl, filename);
  return "downloaded";
}
