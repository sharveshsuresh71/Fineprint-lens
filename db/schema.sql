-- Run once in the Neon SQL editor. The app also creates this table on first use.
CREATE TABLE IF NOT EXISTS saved_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('red', 'amber')),
  label text NOT NULL,
  severity text NOT NULL,
  confidence real NOT NULL,
  phrase_enc text NOT NULL,       -- AES-256-GCM encrypted
  explanation_enc text NOT NULL,  -- AES-256-GCM encrypted
  created_at timestamptz NOT NULL DEFAULT now(),
  dedupe_key text UNIQUE  -- sha256 of label + phrase, prevents duplicate saves
);
