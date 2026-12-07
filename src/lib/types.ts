export type Category = "red" | "amber";
export type Severity = "high" | "medium" | "low";
export type TrustLevel = "high" | "attention" | "none";

export interface Finding {
  id: string;
  category: Category;
  label: string;
  phrase: string;
  explanation: string;
  verify: string;
  severity: Severity;
  confidence: number;
  source: "rules" | "gemini" | "groq";
}

export type AIProvider = "auto" | "gemini" | "groq";

export interface AnalysisResult {
  text: string;
  findings: Finding[];
  level: TrustLevel;
  engine: "rules" | "gemini" | "groq";
  notice: string;
}

export interface SavedFinding {
  id: string;
  category: Category;
  label: string;
  phrase: string;
  explanation: string;
  severity: Severity;
  confidence: number;
  createdAt: string;
}
