import { neon } from "@neondatabase/serverless";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import type { SavedFinding } from "./types";

function sql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  return neon(url);
}

function key(): Buffer {
  const hex = process.env.FINDINGS_ENC_KEY ?? "";
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("FINDINGS_ENC_KEY must be 64 hex characters.");
  return Buffer.from(hex, "hex");
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ct].map((b) => b.toString("base64")).join(":");
}

export function decrypt(payload: string): string {
  const [iv, tag, ct] = payload.split(":").map((s) => Buffer.from(s, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
}

let ready = false;
export async function ensureSchema() {
  if (ready) return;
  await sql()`CREATE TABLE IF NOT EXISTS saved_findings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category text NOT NULL CHECK (category IN ('red', 'amber')),
    label text NOT NULL,
    severity text NOT NULL,
    confidence real NOT NULL,
    phrase_enc text NOT NULL,
    explanation_enc text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await sql()`ALTER TABLE saved_findings ADD COLUMN IF NOT EXISTS dedupe_key text UNIQUE`;
  ready = true;
}

export async function listFindings(): Promise<SavedFinding[]> {
  await ensureSchema();
  const rows = await sql()`SELECT id, category, label, severity, confidence, phrase_enc, explanation_enc, created_at
    FROM saved_findings ORDER BY created_at DESC LIMIT 200`;
  return rows.map((r: any) => ({
    id: r.id,
    category: r.category,
    label: r.label,
    severity: r.severity,
    confidence: r.confidence,
    phrase: decrypt(r.phrase_enc),
    explanation: decrypt(r.explanation_enc),
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function insertFinding(f: {
  category: string; label: string; severity: string; confidence: number; phrase: string; explanation: string;
}): Promise<string | null> {
  await ensureSchema();
  // Same label and phrase counts as a duplicate, so it is not stored twice.
  const dedupe = createHash("sha256").update(`${f.label}|${f.phrase.trim().toLowerCase()}`).digest("hex");
  const rows = await sql()`INSERT INTO saved_findings (category, label, severity, confidence, phrase_enc, explanation_enc, dedupe_key)
    VALUES (${f.category}, ${f.label}, ${f.severity}, ${f.confidence}, ${encrypt(f.phrase)}, ${encrypt(f.explanation)}, ${dedupe})
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING id`;
  return rows.length ? (rows[0].id as string) : null;
}

export async function deleteFinding(id: string) {
  await sql()`DELETE FROM saved_findings WHERE id = ${id}`;
}

export async function deleteAllFindings() {
  await sql()`DELETE FROM saved_findings`;
}
