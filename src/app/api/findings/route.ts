import { NextResponse } from "next/server";
import { deleteAllFindings, deleteFinding, insertFinding, listFindings } from "@/lib/db";

export const runtime = "nodejs";

const UUID = /^[0-9a-f-]{36}$/i;
const CATEGORIES = ["red", "amber"];
const SEVERITIES = ["high", "medium", "low"];

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function friendly(e: unknown): string {
  const m = (e as Error).message ?? "";
  return m.includes("DATABASE_URL") || m.includes("FINDINGS_ENC_KEY")
    ? "Saved findings need DATABASE_URL and FINDINGS_ENC_KEY set on the server."
    : "Could not reach the saved findings database.";
}

export async function GET() {
  try {
    return NextResponse.json({ items: await listFindings() });
  } catch (e) {
    return fail(friendly(e), 503);
  }
}

export async function POST(req: Request) {
  let b: any;
  try {
    b = await req.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  if (
    !CATEGORIES.includes(b.category) || !SEVERITIES.includes(b.severity) ||
    typeof b.label !== "string" || typeof b.phrase !== "string" || typeof b.explanation !== "string" ||
    typeof b.confidence !== "number"
  ) {
    return fail("Invalid finding.", 400);
  }
  if (b.phrase.length > 500 || b.explanation.length > 600 || b.label.length > 80) {
    return fail("Finding is too long.", 413);
  }
  try {
    const id = await insertFinding({
      category: b.category, label: b.label, severity: b.severity,
      confidence: b.confidence, phrase: b.phrase, explanation: b.explanation,
    });
    if (!id) return fail("This finding is already saved.", 409);
    return NextResponse.json({ id }, { status: 201 });
  } catch (e) {
    return fail(friendly(e), 503);
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  try {
    if (url.searchParams.get("all") === "1") {
      await deleteAllFindings();
      return NextResponse.json({ ok: true });
    }
    const id = url.searchParams.get("id") ?? "";
    if (!UUID.test(id)) return fail("Invalid id.", 400);
    await deleteFinding(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(friendly(e), 503);
  }
}
