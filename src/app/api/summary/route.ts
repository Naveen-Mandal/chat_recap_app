import { NextResponse } from "next/server";
import type { AiSummaryPayload, AiSummaryResult } from "@/lib/aiSample";

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_BODY_CHARS = 20_000;

// Note: in-memory state resets on serverless cold starts.
// For high-traffic production apps, replace this Map with Upstash Redis.
const rateLimitStore = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (rateLimitStore.get(ip) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );

  if (recent.length >= RATE_LIMIT_MAX) {
    rateLimitStore.set(ip, recent);
    return true;
  }

  recent.push(now);
  rateLimitStore.set(ip, recent);
  return false;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

function parseJsonResponse(rawText: string): AiSummaryResult {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();

  const parsed = JSON.parse(cleaned) as Partial<AiSummaryResult>;

  return {
    vibe: typeof parsed.vibe === "string" ? parsed.vibe : "Good vibes",
    summary: typeof parsed.summary === "string" ? parsed.summary : "",
    highlights: Array.isArray(parsed.highlights)
      ? parsed.highlights
          .filter((h): h is string => typeof h === "string")
          .slice(0, 4)
      : [],
    awards: Array.isArray(parsed.awards)
      ? parsed.awards
          .filter(
            (a): a is { title: string; winner: string; reason: string } =>
              Boolean(a) &&
              typeof a.title === "string" &&
              typeof a.winner === "string" &&
              typeof a.reason === "string"
          )
          .slice(0, 4)
      : [],
  };
}

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI summary is not configured yet (missing GEMINI_API_KEY)." },
      { status: 503 }
    );
  }

  const ip = getClientIp(req);
  if (isRateLimited(ip)) {
    return NextResponse.json(
      {
        error:
          "Rate limit reached (5 summaries per hour). Please try again later.",
      },
      { status: 429 }
    );
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  if (rawBody.length > MAX_BODY_CHARS) {
    return NextResponse.json(
      { error: "Sample payload is too large." },
      { status: 400 }
    );
  }

  let payload: AiSummaryPayload;
  try {
    payload = JSON.parse(rawBody) as AiSummaryPayload;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  if (
    !payload ||
    typeof payload.context !== "string" ||
    !Array.isArray(payload.snippets) ||
    payload.snippets.length === 0
  ) {
    return NextResponse.json(
      { error: "Missing chat summary context or snippets." },
      { status: 400 }
    );
  }

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const prompt = [
    "You are writing a fun, friendly, non-toxic recap for a chat app.",
    "Names are already masked as Person A, Person B, etc. KEEP using those exact placeholders (e.g. Person A) in your response — do NOT invent real names.",
    "Return ONLY valid JSON matching this exact schema:",
    `{
  "vibe": "short 2-5 word vibe title",
  "summary": "2-3 warm, playful sentences summarizing the chat energy",
  "highlights": ["3-4 concise highlights or recurring topics/inside jokes"],
  "awards": [{ "title": "fun award name", "winner": "Person A", "reason": "short witty reason" }]
}`,
    "",
    "CHAT STATS CONTEXT:",
    payload.context,
    "",
    "MASKED CONVERSATION SNIPPETS:",
    payload.snippets.join("\n---\n"),
  ].join("\n");

  try {
    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.7,
        },
      }),
    });

    if (!geminiRes.ok) {
      let apiReason = "";
      try {
        const errJson = (await geminiRes.json()) as {
          error?: { message?: string; status?: string };
        };
        apiReason = errJson.error?.message ?? errJson.error?.status ?? "";
      } catch {
        // Ignore body parse failure
      }
      // Log only status & Gemini error reason (never chat content or API key)
      console.error("Gemini API error:", geminiRes.status, model, apiReason);

      return NextResponse.json(
        {
          error:
            geminiRes.status === 429
              ? "AI quota limit reached right now. Please try again shortly."
              : "AI service returned an error. Please try again shortly.",
        },
        { status: 502 }
      );
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    const text = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return NextResponse.json(
        { error: "AI service returned an empty response." },
        { status: 502 }
      );
    }

    const result = parseJsonResponse(text);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Failed to generate AI summary." },
      { status: 500 }
    );
  }
}
