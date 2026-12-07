# Fineprint Lens

Fineprint Lens reads visible offer, subscription, advert and contract text and flags possible consumer-protection concerns. It combines on-device OCR, deterministic offline rules, optional Gemini/Groq analysis, and an encrypted Neon Postgres store for saved findings.

> This archive is a Next.js web application. It is not yet a Snap Lens Studio project and does not contain CLAD/Lens Studio build artifacts. It should not be submitted as a SPECS Lens without the separate Lens Studio implementation and required Devpost planning documents.

## Requirements

- Node.js 20 or newer
- npm
- Optional: Gemini API key, Groq API key, and Neon Postgres database

## Run locally (Windows PowerShell)

```powershell
cd fineprint-lens
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Configure Gemini and Groq

The app supports either provider on its own, or both together. In the app, enable deeper AI analysis and choose:

- **Automatic**: Gemini first, Groq fallback.
- **Prefer Gemini**: Gemini first, Groq fallback.
- **Prefer Groq**: Groq first, Gemini fallback.

If the preferred provider is not configured or errors, the other configured provider is tried. Offline rules always run as a baseline and are used when no AI provider is available. The text is sent to an AI provider only when the user enables deeper analysis.

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/app/apikey).
2. Create a Groq API key in [Groq Console](https://console.groq.com/keys).
3. Put the keys in `.env.local` (server-side only):

```dotenv
GEMINI_API_KEY=your_gemini_key
GEMINI_MODEL=gemini-3.8-flash
GROQ_API_KEY=your_groq_key
GROQ_MODEL=llama-3.3-70b-versatile
```

The default Gemini model is `gemini-3.8-flash`; the Groq default is `llama-3.3-70b-versatile`. Change model IDs only to models enabled for your API account. Never put API keys in client-side code, `NEXT_PUBLIC_` variables, screenshots, or a public repository.

## Configure Neon Postgres (saved findings)

Neon is the database provider (`@neondatabase/serverless`), not a third AI model. The app stores saved findings in Neon. It encrypts each saved phrase and explanation with AES-256-GCM before inserting them.

1. Create a project at [Neon](https://console.neon.tech/).
2. Copy the connection string from the Neon dashboard.
3. Generate a 32-byte encryption key in PowerShell:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

4. Add both values to `.env.local`:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DB?sslmode=require
FINDINGS_ENC_KEY=paste_the_64_character_hex_value_here
```

The app creates the `saved_findings` table and its deduplication column automatically on first database use. `db/schema.sql` is also provided if you prefer to initialize the table manually in the Neon SQL Editor. Do not change or lose `FINDINGS_ENC_KEY` after saving data: existing encrypted rows cannot be decrypted with a different key. Back up the key securely and rotate it only with a deliberate data migration.

If Neon is not configured, the Lens analysis and offline rules still work, but the Saved findings feature will report that its database is unavailable.

## Environment variables

| Variable | Required | Purpose |
|---|---:|---|
| `GEMINI_API_KEY` | Optional | Gemini API access |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-3.8-flash` |
| `GROQ_API_KEY` | Optional | Groq API access / fallback |
| `GROQ_MODEL` | Optional | Defaults to `llama-3.3-70b-versatile` |
| `DATABASE_URL` | Optional | Neon Postgres connection string |
| `FINDINGS_ENC_KEY` | Required with Neon | 64-character hex key for AES-256-GCM encryption |

## Checks

```powershell
npm run build
```

Live provider and database checks require your own API keys and Neon connection string. No credentials are included in this project archive.

## Privacy and limitations

- OCR is performed in the browser on the user's device.
- Text is sent to Gemini or Groq only after the user enables deeper AI analysis.
- API keys remain in server environment variables.
- Saved phrases and explanations are encrypted before database insertion.
- Findings are informational and are not legal advice or a guarantee that an offer is safe.
- AI output is checked so flagged phrases must exist in the scanned text; this reduces invented clauses but does not eliminate model errors.
