"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import type { ParserWorkerResponse, ParserWorkerResult } from "@/workers/chatParser.worker";
import ExportGuide from "./ExportGuide";
import RecapDeck from "./RecapDeck";

const ACCEPTED_EXTENSIONS = [".txt", ".zip", ".json"];
const MAX_RECOMMENDED_BYTES = 50 * 1024 * 1024; // 50 MB

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isValidFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

export default function FileUpload() {
  const inputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [result, setResult] = useState<ParserWorkerResult | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  const processFilesInWorker = (files: File[]) => {
    workerRef.current?.terminate();

    const worker = new Worker(
      new URL("../workers/chatParser.worker.ts", import.meta.url)
    );
    workerRef.current = worker;

    setIsParsing(true);
    setResult(null);
    setError(null);

    worker.onmessage = (event: MessageEvent<ParserWorkerResponse>) => {
      setIsParsing(false);
      if (event.data.ok) {
        setResult(event.data.data);
      } else {
        setError(event.data.error);
      }
      worker.terminate();
      workerRef.current = null;
    };

    worker.onerror = () => {
      setIsParsing(false);
      setError("Something went wrong while reading the file.");
      worker.terminate();
      workerRef.current = null;
    };

    worker.postMessage(files);
  };

  const handleFiles = (fileList: FileList | null) => {
    setError(null);
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    if (!files.every(isValidFile)) {
      setSelectedFiles([]);
      setResult(null);
      setError(
        "Please upload a .txt, .zip (WhatsApp), or .json (Instagram) file."
      );
      return;
    }

    const totalSize = files.reduce((sum, f) => sum + f.size, 0);
    if (totalSize > MAX_RECOMMENDED_BYTES) {
      setSelectedFiles([]);
      setResult(null);
      setError(
        "This export is over 50 MB. Export without media (WhatsApp) or upload only the message_*.json files (Instagram)."
      );
      return;
    }

    setSelectedFiles(files);
    processFilesInWorker(files);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleReset = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setSelectedFiles([]);
    setResult(null);
    setIsParsing(false);
    setError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }, []);

  if (result) {
    return (
      <RecapDeck
        chat={result.chat}
        stats={result.stats}
        onClose={handleReset}
      />
    );
  }

  const totalBytes = selectedFiles.reduce((sum, f) => sum + f.size, 0);
  const displayName =
    selectedFiles.length === 1
      ? selectedFiles[0].name
      : `${selectedFiles.length} files selected`;

  return (
    <div className="w-full max-w-md space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept=".txt,.zip,.json"
        multiple
        onChange={handleInputChange}
        className="hidden"
      />

      {selectedFiles.length === 0 ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
            isDragging
              ? "border-emerald-400 bg-emerald-500/10"
              : "border-zinc-700 bg-zinc-900/60 hover:border-zinc-500 hover:bg-zinc-900"
          }`}
        >
          <p className="text-base font-medium text-zinc-100">
            Tap to select your chat export
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            or drag and drop it here
          </p>
          <p className="mt-4 rounded-full bg-zinc-800 px-3 py-1 text-xs text-zinc-300">
            WhatsApp (.txt, .zip) · Instagram (one or more .json)
          </p>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-zinc-100">
                {displayName}
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                {formatFileSize(totalBytes)}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
              {isParsing ? "Building..." : "Error"}
            </span>
          </div>

          {isParsing && (
            <p className="text-sm text-zinc-400">
              Building your recap slides on your device...
            </p>
          )}

          <button
            type="button"
            onClick={handleReset}
            className="w-full rounded-xl border border-zinc-700 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800"
          >
            Choose different files
          </button>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          {error}
        </p>
      )}

      <ExportGuide />
    </div>
  );
}
