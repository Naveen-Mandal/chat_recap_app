"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import type { ChatStats } from "@/lib/stats";
import type { ParserWorkerResponse } from "@/workers/chatParser.worker";

const ACCEPTED_EXTENSIONS = [".txt", ".zip", ".json"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isValidFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

function formatReplyTime(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 1) return "< 1 min";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export default function FileUpload() {
  const inputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [stats, setStats] = useState<ChatStats | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Clean up any running background worker if the user leaves the page
  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  const processFileInWorker = (file: File) => {
    workerRef.current?.terminate();

    const worker = new Worker(
      new URL("../workers/chatParser.worker.ts", import.meta.url)
    );
    workerRef.current = worker;

    setIsParsing(true);
    setStats(null);
    setError(null);

    worker.onmessage = (event: MessageEvent<ParserWorkerResponse>) => {
      setIsParsing(false);
      if (event.data.ok) {
        setStats(event.data.data.stats);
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

    worker.postMessage(file);
  };

  const handleFile = (file: File | undefined) => {
    setError(null);
    if (!file) return;

    if (!isValidFile(file)) {
      setSelectedFile(null);
      setStats(null);
      setError(
        "Please upload a .txt, .zip (WhatsApp), or .json (Instagram) file."
      );
      return;
    }

    setSelectedFile(file);
    processFileInWorker(file);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0]);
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
    handleFile(e.dataTransfer.files?.[0]);
  };

  const handleReset = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setSelectedFile(null);
    setStats(null);
    setIsParsing(false);
    setError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  return (
    <div className="w-full max-w-md space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept=".txt,.zip,.json"
        onChange={handleInputChange}
        className="hidden"
      />

      {!selectedFile ? (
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
            WhatsApp (.txt, .zip) · Instagram (.json)
          </p>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-zinc-100">
                {selectedFile.name}
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                {formatFileSize(selectedFile.size)}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
              {isParsing ? "Analyzing..." : stats ? "Ready" : "Selected"}
            </span>
          </div>

          {isParsing && (
            <p className="text-sm text-zinc-400">
              Crunching your chat stats on your device...
            </p>
          )}

          {stats && (
            <div className="space-y-4">
              {/* Main numbers */}
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-zinc-950/70 p-4 text-left">
                <div>
                  <p className="text-xs text-zinc-500">Total messages</p>
                  <p className="mt-0.5 text-lg font-semibold text-zinc-100">
                    {stats.totalMessages.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Longest streak</p>
                  <p className="mt-0.5 text-lg font-semibold text-zinc-100">
                    {stats.longestStreakDays} days
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Most active hour</p>
                  <p className="mt-0.5 text-sm font-medium text-zinc-200">
                    {formatHour(stats.mostActiveHour)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Most active day</p>
                  <p className="mt-0.5 text-sm font-medium text-zinc-200">
                    {WEEKDAYS[stats.mostActiveWeekday]}
                  </p>
                </div>
              </div>

              {/* Top emojis */}
              {stats.topEmojis.length > 0 && (
                <div className="rounded-xl bg-zinc-950/70 p-4 text-left">
                  <p className="text-xs font-medium text-zinc-400">
                    Top emojis
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {stats.topEmojis.map((item) => (
                      <span
                        key={item.emoji}
                        className="rounded-full bg-zinc-800 px-2.5 py-1 text-sm text-zinc-100"
                      >
                        {item.emoji}{" "}
                        <span className="text-xs text-zinc-400">
                          {item.count.toLocaleString()}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Participants breakdown */}
              <div className="rounded-xl bg-zinc-950/70 p-4 text-left">
                <p className="text-xs font-medium text-zinc-400">
                  {stats.isGroup ? "Top participants" : "Breakdown"}
                </p>
                <div className="mt-3 space-y-3">
                  {stats.participants.slice(0, 5).map((person) => (
                    <div key={person.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate font-medium text-zinc-200">
                          {person.name}
                        </span>
                        <span className="shrink-0 text-zinc-400">
                          {person.messageCount.toLocaleString()} (
                          {person.percentage}%) · reply{" "}
                          {formatReplyTime(person.avgReplyMinutes)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-emerald-400"
                          style={{ width: `${person.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Group awards */}
              {stats.isGroup && stats.awards.length > 0 && (
                <div className="rounded-xl bg-zinc-950/70 p-4 text-left">
                  <p className="text-xs font-medium text-zinc-400">
                    Group awards
                  </p>
                  <div className="mt-2 space-y-2">
                    {stats.awards.map((award) => (
                      <div
                        key={award.title}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-zinc-400">{award.title}</span>
                        <span className="truncate font-medium text-zinc-100">
                          {award.winner}{" "}
                          <span className="font-normal text-zinc-500">
                            ({award.detail})
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleReset}
            className="w-full rounded-xl border border-zinc-700 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800"
          >
            Choose a different file
          </button>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
