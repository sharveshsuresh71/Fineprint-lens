"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalysisResult, Finding, SavedFinding, TrustLevel } from "@/lib/types";
import { levelFor, localResult } from "@/lib/rules";
import { SCENARIOS } from "@/lib/demo";

type Tab = "lens" | "saved" | "privacy";
type Mode = "demo" | "paste" | "camera" | "upload";

const TAB_LABEL: Record<Tab, string> = { lens: "Lens", saved: "Saved findings", privacy: "Privacy" };
const MODE_LABEL: Record<Mode, string> = { demo: "Sample scenarios", paste: "Paste text", camera: "Camera", upload: "Upload image" };

const LEVEL_UI: Record<TrustLevel, { label: string; hint: string; width: string; bar: string }> = {
  high: {
    label: "High concern",
    hint: "Several terms here may cost you money or lock you in.",
    width: "w-full",
    bar: "from-rose-500 via-fuchsia-500 to-violet-500",
  },
  attention: {
    label: "Needs attention",
    hint: "Pressure or unclear wording found. Read the details first.",
    width: "w-3/5",
    bar: "from-amber-400 to-violet-400",
  },
  none: {
    label: "No obvious issues detected",
    hint: "Only the readable text was checked. This is not a guarantee.",
    width: "w-1/5",
    bar: "from-cyan-400 to-cyan-300",
  },
};

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
      </defs>
      <circle cx="10" cy="10" r="6.5" fill="none" stroke="url(#lg)" strokeWidth="2.2" />
      <line x1="15" y1="15" x2="21" y2="21" stroke="url(#lg)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function Highlighted({
  text, findings, activeId, onPick,
}: {
  text: string; findings: Finding[]; activeId: string | null; onPick: (id: string) => void;
}) {
  if (!text) return <p className="text-sm text-muted">No text yet.</p>;
  type Seg = { t: string; f?: Finding };
  let segs: Seg[] = [{ t: text }];
  for (const f of findings) {
    const pattern = new RegExp(f.phrase.trim().split(/\s+/).map(escapeRe).join("\\s+"), "i");
    segs = segs.flatMap((seg): Seg[] => {
      if (seg.f) return [seg];
      const m = pattern.exec(seg.t);
      if (!m) return [seg];
      return [{ t: seg.t.slice(0, m.index) }, { t: m[0], f }, { t: seg.t.slice(m.index + m[0].length) }];
    });
  }
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed text-white/85">
      {segs.map((s, i) => {
        if (!s.f) return <span key={i}>{s.t}</span>;
        const f = s.f;
        const tone = f.category === "red"
          ? "bg-rose-500/25 text-rose-100 ring-1 ring-rose-400/50"
          : "bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/50";
        return (
          <mark
            key={i}
            onClick={() => onPick(f.id)}
            className={`cursor-pointer rounded px-0.5 ${tone} ${activeId === f.id ? "ring-2" : ""}`}
          >
            {s.t}
          </mark>
        );
      })}
    </p>
  );
}

function TrustMeter({ level, notice }: { level: TrustLevel; notice: string }) {
  const ui = LEVEL_UI[level];
  return (
    <div className="glass p-5">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-xs uppercase tracking-[0.2em] text-muted">Trust meter</span>
        <span className="font-medium">{ui.label}</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
        <div className={`meter-fill h-full rounded-full bg-gradient-to-r ${ui.bar} ${ui.width}`} />
      </div>
      <p className="mt-3 text-sm text-muted">{ui.hint}</p>
      <p className="mt-2 text-xs text-muted/80">{notice}</p>
    </div>
  );
}

function FindingButton({ f, active, onPick }: { f: Finding; active: boolean; onPick: (id: string) => void }) {
  return (
    <button
      onClick={() => onPick(f.id)}
      className={`glass-btn !h-auto w-full justify-start !whitespace-normal py-3 text-left ${active ? "glass-btn-active" : ""}`}
    >
      <span className="block">
        <span className="block font-medium">{f.label}</span>
        <span className="mt-1 block text-xs text-muted">{f.phrase}</span>
      </span>
    </button>
  );
}

export default function Page() {
  const [tab, setTab] = useState<Tab>("lens");
  const [mode, setMode] = useState<Mode>("demo");
  const [demoId, setDemoId] = useState(SCENARIOS[0].id);
  const [text, setText] = useState("");
  const [pasteDraft, setPasteDraft] = useState("");
  const [useAI, setUseAI] = useState(false);
  const [aiProvider, setAiProvider] = useState<"auto" | "gemini" | "groq">("auto");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocrNote, setOcrNote] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [onlyRed, setOnlyRed] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceLog, setVoiceLog] = useState("");
  const [command, setCommand] = useState("");
  const [saved, setSaved] = useState<SavedFinding[]>([]);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<any>(null);
  const handlerRef = useRef<(cmd: string) => void>(() => {});

  const findings = result?.findings ?? [];
  const selected = findings.find((f) => f.id === selectedId) ?? null;
  const shown = onlyRed ? findings.filter((f) => f.category === "red") : findings;
  const reds = shown.filter((f) => f.category === "red");
  const ambers = shown.filter((f) => f.category === "amber");

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
  }, []);

  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);
  useEffect(() => { if (mode !== "camera") stopCamera(); }, [mode, stopCamera]);

  // Sample scenarios: offline rules only, clearly labelled as samples.
  useEffect(() => {
    if (mode !== "demo") return;
    const s = SCENARIOS.find((x) => x.id === demoId) ?? SCENARIOS[0];
    setText(s.text);
    setResult(localResult(s.text, true));
    setSelectedId(null);
    setError(null);
    setOcrNote(null);
  }, [mode, demoId]);

  const analyze = useCallback(async (t: string) => {
    if (!t.trim()) { setError("Can't read this text."); return; }
    setBusy(true);
    setError(null);
    setSelectedId(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: t, useAI, aiProvider }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Analysis failed.");
      setResult(data as AnalysisResult);
    } catch (e) {
      setError(`${(e as Error).message} Showing offline checks instead.`);
      setResult(localResult(t, false));
    } finally {
      setBusy(false);
    }
  }, [useAI, aiProvider]);

  const readImage = async (source: HTMLCanvasElement | File) => {
    setScanning(true);
    setError(null);
    setOcrNote("Reading text on this device…");
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng");
      const { data } = await worker.recognize(source);
      await worker.terminate();
      const clean = data.text.replace(/\n{3,}/g, "\n\n").trim();
      if (!clean) {
        setOcrNote("Can't read this text. Try better lighting or a closer crop.");
        return;
      }
      setText(clean);
      setOcrNote(`On-device OCR confidence is about ${Math.round(data.confidence)}%. Check the text before trusting results.`);
      await analyze(clean);
    } catch {
      setOcrNote("Can't read this text.");
    } finally {
      setScanning(false);
    }
  };

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamOn(true);
    } catch {
      setError("Camera unavailable or permission was denied. Use paste or upload instead.");
    }
  };

  const captureFrame = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")?.drawImage(v, 0, 0);
    readImage(c);
  };

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/") || f.size > 8 * 1024 * 1024) {
      setError("Please upload an image under 8 MB.");
      return;
    }
    readImage(f);
  };

  const loadSaved = useCallback(async () => {
    const res = await fetch("/api/findings");
    const data = await res.json();
    if (res.ok) setSaved(data.items ?? []);
    else setSaveMsg(data.error ?? "Could not load saved findings.");
  }, []);

  useEffect(() => { if (tab === "saved") loadSaved(); }, [tab, loadSaved]);

  const saveFinding = async (f: Finding) => {
    setSaveMsg(null);
    const res = await fetch("/api/findings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: f.category, label: f.label, phrase: f.phrase,
        explanation: f.explanation, severity: f.severity, confidence: f.confidence,
      }),
    });
    const data = await res.json();
    setSaveMsg(res.ok ? "Saved to your list." : data.error ?? "Could not save.");
    if (res.ok) loadSavedCount();
  };

  const loadSavedCount = useCallback(async () => {
    const res = await fetch("/api/findings");
    const data = await res.json();
    if (res.ok) setSaved(data.items ?? []);
  }, []);

  const deleteSaved = async (id: string) => {
    await fetch(`/api/findings?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    loadSaved();
  };

  const deleteAllSaved = async () => {
    if (!window.confirm("Delete all saved findings? This cannot be undone.")) return;
    await fetch("/api/findings?all=1", { method: "DELETE" });
    loadSaved();
  };

  const speak = (s: string) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(s));
  };

  const explain = (f: Finding) =>
    speak(`${f.label}. The text says: ${f.phrase}. ${f.explanation} Before you commit: ${f.verify}`);

  const handleCommand = (raw: string) => {
    const c = raw.toLowerCase().trim();
    setVoiceLog(`Heard: "${raw}"`);
    if (c.includes("explain")) {
      const f = selected ?? findings[0];
      if (!f) return speak("There are no findings to explain yet.");
      setSelectedId(f.id);
      explain(f);
    } else if (c.includes("read the fine print")) {
      speak(text || "There is no text to read yet.");
    } else if (c.includes("hidden charge")) {
      setOnlyRed(true);
      const n = findings.filter((f) => f.category === "red").length;
      speak(n ? `${n} hidden cost or renewal terms flagged.` : "No hidden charges were flagged.");
    } else if (c.includes("what should i check")) {
      const checks = findings.slice(0, 3).map((f) => f.verify).join(" ");
      speak(checks || "No specific checks were flagged in the readable text.");
    } else if (c.includes("save")) {
      if (selected) saveFinding(selected);
      else setVoiceLog("Select a finding first, then say save.");
    } else {
      setVoiceLog(`Command not recognised: "${raw}". Try "explain this" or "show hidden charges".`);
    }
  };
  handlerRef.current = handleCommand;

  const toggleVoice = () => {
    const W = window as any;
    const SR = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!SR) {
      setVoiceLog("Voice commands aren't supported in this browser. Use the buttons or the text box.");
      return;
    }
    if (voiceOn) {
      recRef.current?.stop();
      setVoiceOn(false);
      return;
    }
    const r = new SR();
    r.lang = "en-US";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e: any) => handlerRef.current(e.results[0][0].transcript);
    r.onend = () => setVoiceOn(false);
    r.onerror = () => { setVoiceLog("Voice input stopped. Try again or type a command."); setVoiceOn(false); };
    r.start();
    recRef.current = r;
    setVoiceOn(true);
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8">
          <div className="flex items-center gap-3">
            <Logo />
            <div>
              <div className="text-base font-semibold tracking-tight">FinePrint Lens</div>
              <div className="text-xs text-muted">See the catch before you commit.</div>
            </div>
          </div>
          <nav className="flex flex-wrap gap-2" aria-label="Primary">
            {(["lens", "saved", "privacy"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                aria-current={tab === t ? "page" : undefined}
                className={`glass-btn ${tab === t ? "glass-btn-active" : ""}`}
              >
                {TAB_LABEL[t]}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        {tab === "lens" && (
          <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
            <section className="glass space-y-4 p-5">
              <div className="flex flex-wrap gap-2">
                {(["demo", "paste", "camera", "upload"] as Mode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => { setMode(m); setError(null); }}
                    className={`glass-btn ${mode === m ? "glass-btn-active" : ""}`}
                  >
                    {MODE_LABEL[m]}
                  </button>
                ))}
              </div>

              {mode === "demo" && (
                <div className="space-y-3">
                  <p className="text-sm text-muted">
                    Sample scenarios use offline rules and are labelled as samples, not live AI.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SCENARIOS.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setDemoId(s.id)}
                        className={`glass-btn ${demoId === s.id ? "glass-btn-active" : ""}`}
                      >
                        {s.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mode === "paste" && (
                <div className="space-y-3">
                  <textarea
                    value={pasteDraft}
                    onChange={(e) => setPasteDraft(e.target.value)}
                    rows={6}
                    placeholder="Paste text from a price tag, advert, sign-up screen or contract"
                    className="w-full rounded-xl border border-white/15 bg-black/50 p-3 text-sm outline-none focus:border-cyan-400/70"
                  />
                  <button
                    className="glass-btn glass-btn-solid"
                    disabled={busy}
                    onClick={() => { setText(pasteDraft); analyze(pasteDraft); }}
                  >
                    {busy ? "Analysing…" : "Analyse text"}
                  </button>
                </div>
              )}

              {mode === "camera" && (
                <div className="space-y-3">
                  <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/15 bg-black">
                    <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                    {scanning && <div className="scan-line" aria-hidden="true" />}
                    {!camOn && (
                      <div className="absolute inset-0 grid place-items-center text-sm text-muted">Camera is off</div>
                    )}
                  </div>
                  {camOn && (
                    <div className="flex items-center gap-2 text-xs text-cyan-300">
                      <span className="rec-dot" /> Camera is active
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {!camOn ? (
                      <button className="glass-btn glass-btn-solid" onClick={startCamera}>Start camera</button>
                    ) : (
                      <>
                        <button className="glass-btn glass-btn-solid" onClick={captureFrame} disabled={scanning}>
                          Scan this frame
                        </button>
                        <button className="glass-btn" onClick={stopCamera}>Stop camera</button>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-muted">Frames are read on this device and are not stored.</p>
                </div>
              )}

              {mode === "upload" && (
                <div className="space-y-3">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={onFile}
                    className="block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-white/90 file:px-4 file:py-2 file:text-sm file:font-medium file:text-black"
                  />
                  <p className="text-xs text-muted">Images up to 8 MB. Text is read on this device.</p>
                </div>
              )}

              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={useAI}
                  onChange={(e) => setUseAI(e.target.checked)}
                  className="mt-1 accent-cyan-400"
                />
                <span className="text-muted">
                  Send this text to Gemini or Groq for deeper analysis. Off uses built-in rule checks only and sends nothing to AI services.
                </span>
              </label>
              {useAI && (
                <label className="block space-y-1 text-sm">
                  <span className="text-xs uppercase tracking-[0.16em] text-muted">AI provider</span>
                  <select
                    value={aiProvider}
                    onChange={(e) => setAiProvider(e.target.value as "auto" | "gemini" | "groq")}
                    className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-300"
                  >
                    <option value="auto">Automatic (Gemini first, Groq fallback)</option>
                    <option value="gemini">Prefer Gemini (Groq fallback)</option>
                    <option value="groq">Prefer Groq (Gemini fallback)</option>
                  </select>
                  <span className="block text-xs text-muted">The selected provider is tried first. If it fails, the other configured provider is tried automatically.</span>
                </label>
              )}

              {ocrNote && <p className="text-xs text-cyan-200/80" role="status">{ocrNote}</p>}
              {error && <p className="text-xs text-rose-300" role="alert">{error}</p>}

              <div>
                <div className="mb-2 text-xs uppercase tracking-[0.2em] text-muted">Detected text</div>
                <div className="max-h-72 overflow-y-auto rounded-xl border border-white/10 bg-black/40 p-4">
                  <Highlighted text={text} findings={findings} activeId={selectedId} onPick={setSelectedId} />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs uppercase tracking-[0.2em] text-muted">Voice or text command</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={toggleVoice}
                    className={`glass-btn ${voiceOn ? "glass-btn-active" : ""}`}
                    aria-pressed={voiceOn}
                  >
                    {voiceOn ? "Listening…" : "Speak a command"}
                  </button>
                  <form
                    className="flex flex-1 gap-2"
                    onSubmit={(e) => { e.preventDefault(); if (command.trim()) handleCommand(command); setCommand(""); }}
                  >
                    <input
                      value={command}
                      onChange={(e) => setCommand(e.target.value)}
                      placeholder='Try "explain this" or "show hidden charges"'
                      className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/50 px-3 text-sm outline-none focus:border-cyan-400/70"
                    />
                    <button className="glass-btn" type="submit">Run</button>
                  </form>
                </div>
                {voiceLog && <p className="text-xs text-muted" role="status">{voiceLog}</p>}
              </div>
            </section>

            <section className="space-y-5">
              {result && <TrustMeter level={result.level} notice={result.notice} />}

              {findings.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    className={`glass-btn ${onlyRed ? "glass-btn-active" : ""}`}
                    onClick={() => setOnlyRed((v) => !v)}
                    aria-pressed={onlyRed}
                  >
                    {onlyRed ? "Showing hidden charges only" : "Show hidden charges only"}
                  </button>
                </div>
              )}

              <div className="glass p-5">
                <h2 className="mb-3 text-sm font-semibold text-rose-200">Red: check carefully</h2>
                {reds.length === 0 ? (
                  <p className="text-sm text-muted">No hidden costs, renewals or cancellation limits flagged.</p>
                ) : (
                  <div className="space-y-2">
                    {reds.map((f) => <FindingButton key={f.id} f={f} active={selectedId === f.id} onPick={setSelectedId} />)}
                  </div>
                )}
              </div>

              <div className="glass p-5">
                <h2 className="mb-3 text-sm font-semibold text-amber-200">Amber: pressure or unclear terms</h2>
                {ambers.length === 0 ? (
                  <p className="text-sm text-muted">No pressure tactics or unclear conditions flagged.</p>
                ) : (
                  <div className="space-y-2">
                    {ambers.map((f) => <FindingButton key={f.id} f={f} active={selectedId === f.id} onPick={setSelectedId} />)}
                  </div>
                )}
              </div>

              <div className="glass p-5">
                <h2 className="mb-3 text-sm font-semibold text-emerald-200">Green: no issues detected</h2>
                <p className="text-sm text-muted">
                  {findings.length === 0
                    ? "No suspicious terms were found in the readable text. Only visible text was checked, so this is not a guarantee."
                    : "No further green items. Only the readable text was checked, so this is not a guarantee."}
                </p>
              </div>

              {selected && (
                <div className="glass space-y-3 p-5" role="region" aria-label="Finding details">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-semibold">{selected.label}</h2>
                    <span className="text-xs text-muted">
                      {selected.severity} severity · {Math.round(selected.confidence * 100)}% confidence · {selected.source === "rules" ? "offline rules" : `live AI (${selected.source})`}
                    </span>
                  </div>
                  <blockquote className="border-l-2 border-cyan-400/70 pl-3 text-sm text-white/85">{selected.phrase}</blockquote>
                  <p className="text-sm text-white/80">{selected.explanation}</p>
                  <p className="text-sm text-muted"><span className="text-white/90">Before you commit:</span> {selected.verify}</p>
                  <p className="text-xs text-muted/80">This is an informational explanation, not legal advice.</p>
                  <div className="flex flex-wrap gap-2">
                    <button className="glass-btn" onClick={() => explain(selected)}>Read aloud</button>
                    <button className="glass-btn glass-btn-solid" onClick={() => saveFinding(selected)}>Save finding</button>
                    <button className="glass-btn" onClick={() => setSelectedId(null)}>Close</button>
                  </div>
                  {saveMsg && <p className="text-xs text-muted" role="status">{saveMsg}</p>}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === "saved" && (
          <section className="glass mx-auto max-w-3xl space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Saved findings</h2>
              {saved.length > 0 && (
                <button className="glass-btn" onClick={deleteAllSaved}>Delete all</button>
              )}
            </div>
            {saveMsg && <p className="text-xs text-rose-300" role="alert">{saveMsg}</p>}
            {saved.length === 0 ? (
              <p className="text-sm text-muted">Nothing saved yet. Open a finding in the Lens and choose Save finding.</p>
            ) : (
              <ul className="space-y-3">
                {saved.map((s) => (
                  <li key={s.id} className="rounded-xl border border-white/10 bg-black/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span>
                        {s.category === "red" ? "Red" : "Amber"} · {s.severity} severity · {new Date(s.createdAt).toLocaleDateString()}
                      </span>
                      <button className="glass-btn" onClick={() => deleteSaved(s.id)}>Delete</button>
                    </div>
                    <div className="mt-2 font-medium">{s.label}</div>
                    <blockquote className="mt-2 border-l-2 border-cyan-400/70 pl-3 text-sm text-white/85">{s.phrase}</blockquote>
                    <p className="mt-2 text-sm text-muted">{s.explanation}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === "privacy" && (
          <section className="glass mx-auto max-w-3xl space-y-5 p-6 text-sm leading-relaxed text-white/85">
            <h2 className="text-lg font-semibold">Privacy and how results work</h2>
            <ul className="list-none space-y-3">
              <li><span className="font-medium text-white">Camera:</span> starts only when you press Start camera. A red indicator shows when it is active.</li>
              <li><span className="font-medium text-white">Frames:</span> camera frames are read on your device and are not stored.</li>
              <li><span className="font-medium text-white">AI services:</span> text is sent to your selected Gemini/Groq provider only when deeper analysis is enabled. The other configured provider is a fallback. API keys stay on the server.</li>
              <li><span className="font-medium text-white">Saved findings:</span> stored in an encrypted Neon database. Delete one at a time or all at once from Saved findings.</li>
              <li><span className="font-medium text-white">Accuracy:</span> findings link to text that was actually read. Results are informational, never legal advice, and never a guarantee that an offer is safe.</li>
              <li><span className="font-medium text-white">Sample data:</span> the five sample scenarios are labelled as samples and use offline rules, not live AI.</li>
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
