import type { AnalysisResult, Category, Finding, Severity, TrustLevel } from "./types";

interface Rule {
  id: string;
  category: Category;
  label: string;
  severity: Severity;
  pattern: RegExp;
  explanation: string;
  verify: string;
}

// Offline checks. These always run, so the app works without any AI key.
const RULES: Rule[] = [
  {
    id: "auto-renew", category: "red", label: "Automatic renewal", severity: "high",
    pattern: /\b(auto(?:matic(?:ally)?)?[\s-]?renew\w*|automatically (?:converts?|renews?|charged|billed))\b/i,
    explanation: "This suggests the subscription may renew on its own unless you cancel first.",
    verify: "Find the renewal date and the cancellation deadline before you sign up.",
  },
  {
    id: "trial-convert", category: "red", label: "Trial converts to paid", severity: "high",
    pattern: /\bfree trial\b[^.]*?\b(?:convert\w*|charged?|billed?|bill)\b/i,
    explanation: "You may be charged when the free trial ends unless you cancel beforehand.",
    verify: "Check the trial length, the price after it ends, and how to cancel.",
  },
  {
    id: "hidden-fee", category: "red", label: "Additional fees", severity: "medium",
    pattern: /\b(?:additional|hidden|service|processing|booking|administration|admin|handling)\s+fees?\b|\bplus\s+(?:applicable\s+)?(?:taxes|fees)\b|\bexcludes?\s+(?:a\s+)?(?:\$?\d+\s+)?(?:booking|service|processing)?\s*fees?\b/i,
    explanation: "The advertised price may not include extra fees that are added later.",
    verify: "Ask for the total price including every fee before you pay.",
  },
  {
    id: "cancel-restrict", category: "red", label: "Cancellation restriction", severity: "high",
    pattern: /\b(?:cancellation fee|must (?:cancel|give notice)|cancel(?:lations?)? (?:is )?only (?:permitted|allowed|possible))\b/i,
    explanation: "Cancelling or getting money back may be limited, or may cost you extra.",
    verify: "Find the cancellation method, the notice period, and any fee.",
  },
  {
    id: "refund-condition", category: "red", label: "Refund condition", severity: "medium",
    pattern: /\b(?:non-?refundable|no refunds?|refunds? (?:are|is) (?:not|never)|no money back)\b/i,
    explanation: "You may not get your money back, or only under limited conditions.",
    verify: "Ask for the refund policy in writing before you pay.",
  },
  {
    id: "lock-in", category: "red", label: "Contract lock-in", severity: "high",
    pattern: /\b(?:\d+|twelve|twenty[\s-]four|minimum)[\s-]?(?:month|year)s?\s+(?:minimum|contract|commitment|term)\b|\bcontract (?:term|period) of\b/i,
    explanation: "You may be committed for a set period even if you want to leave earlier.",
    verify: "Confirm the full commitment length and any early-exit costs.",
  },
  {
    id: "deposit-condition", category: "red", label: "Deposit condition", severity: "medium",
    pattern: /\bdeposit\b[^.]*?\b(?:forfeit\w*|withheld|deducted|non-?refundable|retained)\b/i,
    explanation: "Part or all of a deposit may be kept under conditions described in the text.",
    verify: "Ask for the deductible damages list and the return timeline in writing.",
  },
  {
    id: "today-only", category: "amber", label: "Time pressure", severity: "medium",
    pattern: /\b(?:today only|ends (?:today|tonight|soon)|hurry|last chance|expires? (?:today|soon)|limited[\s-]time)\b/i,
    explanation: "The wording pushes you to decide quickly. Deadlines like this are often not as strict as they sound.",
    verify: "Check whether the offer really ends, and whether it returns later at the same price.",
  },
  {
    id: "scarcity", category: "amber", label: "Scarcity claim", severity: "low",
    pattern: /\b(?:only \d+ left|limited (?:availability|stock|spots)|selling fast|almost gone)\b/i,
    explanation: "Scarcity claims are hard to verify from the text alone.",
    verify: "Check the item's availability with the seller or another store.",
  },
  {
    id: "unclear-conditions", category: "amber", label: "Unclear conditions", severity: "medium",
    pattern: /\b(?:conditions? apply|terms (?:and|&) conditions apply|see (?:details|terms)|exclusions? apply|while stocks last|up to \d+% off)\b/i,
    explanation: "Key conditions are not shown here, so the offer may be narrower than it looks.",
    verify: "Read the full terms before relying on the discount or price.",
  },
  {
    id: "exclusions", category: "amber", label: "Exclusions", severity: "low",
    pattern: /\b(?:not (?:valid|applicable|included)|excludes?)\b/i,
    explanation: "Some items or customers may be excluded from this offer.",
    verify: "Check whether the exclusions apply to you.",
  },
];

function sentenceAround(text: string, index: number): string {
  let start = index;
  while (start > 0 && !/[.!?\n]/.test(text[start - 1])) start--;
  let end = index;
  while (end < text.length && !/[.!?\n]/.test(text[end])) end++;
  if (end < text.length) end++;
  return text.slice(start, end).trim().slice(0, 240);
}

export function runRules(text: string): Finding[] {
  const out: Finding[] = [];
  const seen = new Set<string>();
  for (const rule of RULES) {
    const m = rule.pattern.exec(text);
    if (!m) continue;
    const phrase = sentenceAround(text, m.index);
    const key = `${rule.id}|${phrase}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `rules-${rule.id}`,
      category: rule.category,
      label: rule.label,
      phrase,
      explanation: rule.explanation,
      verify: rule.verify,
      severity: rule.severity,
      confidence: 0.6,
      source: "rules",
    });
  }
  return out;
}

export function levelFor(findings: Finding[]): TrustLevel {
  if (findings.some((f) => f.category === "red")) return "high";
  if (findings.some((f) => f.category === "amber")) return "attention";
  return "none";
}

export function localResult(text: string, sample: boolean): AnalysisResult {
  const findings = runRules(text);
  return {
    text,
    findings,
    level: levelFor(findings),
    engine: "rules",
    notice: sample
      ? "Sample scenario checked with offline rules. This is not live AI analysis."
      : "Offline rule checks were used. This is an informational assessment, not a guarantee or legal advice.",
  };
}
