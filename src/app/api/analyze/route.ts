import { NextResponse } from "next/server";
import { analyzeText } from "@/lib/analyze";
import type { AIProvider } from "@/lib/types";

export const runtime = "nodejs";

// Simple in-memory rate limit. Use a shared store (e.g. Redis) in production.
const hits = new Map<string, number[]>();
function allow(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 20) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!allow(ip)) {
    return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
  }

  let body: { text?: unknown; useAI?: unknown; aiProvider?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (typeof body.text !== "string" || body.text.trim().length === 0) {
    return NextResponse.json({ error: "Can't read this text." }, { status: 400 });
  }
  if (body.text.length > 8000) {
    return NextResponse.json({ error: "Text is too long. Analyse a smaller section." }, { status: 413 });
  }

  const requested = body.aiProvider;
  const aiProvider: AIProvider = requested === "gemini" || requested === "groq" ? requested : "auto";
  const result = await analyzeText(body.text, body.useAI === true, aiProvider);
  return NextResponse.json(result);
}
