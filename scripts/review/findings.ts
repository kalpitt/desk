// Shape check for the shared findings format (docs/reviews/findings-schema.json).
export type Severity = 'P0' | 'P1' | 'P2' | 'P3';
export interface Finding {
  severity: Severity;
  category: string;
  file: string;
  line: number;
  evidence: string;
  problem: string;
  fix: string;
}
/** An earlier finding the reviewer takes back after the author disputed it (docs/reviews/DISPUTES.md). */
export interface Withdrawn {
  file: string;
  line: number;
  why: string;
}
export interface Review {
  verdict: 'pass' | 'block';
  summary: string;
  findings: Finding[];
  withdrawn: Withdrawn[];
}

const SEVERITIES = new Set(['P0', 'P1', 'P2', 'P3']);
const CATEGORIES = new Set(['security', 'privacy-egress', 'memory-phone-limits', 'weak-test', 'pattern-drift', 'licence', 'rule-violation', 'correctness', 'other']);

/** Returns the review if it matches the schema exactly enough to trust, otherwise null. */
export function parseReview(value: unknown): Review | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (v.verdict !== 'pass' && v.verdict !== 'block') return null;
  if (typeof v.summary !== 'string' || !Array.isArray(v.findings)) return null;
  const findings: Finding[] = [];
  for (const f of v.findings as unknown[]) {
    if (typeof f !== 'object' || f === null) return null;
    const x = f as Record<string, unknown>;
    if (!SEVERITIES.has(x.severity as string) || !CATEGORIES.has(x.category as string)) return null;
    if (typeof x.file !== 'string' || typeof x.evidence !== 'string' || typeof x.problem !== 'string' || typeof x.fix !== 'string') return null;
    if (typeof x.line !== 'number' || !Number.isInteger(x.line) || x.line < 1) return null;
    findings.push({ severity: x.severity as Severity, category: x.category as string, file: x.file, line: x.line, evidence: x.evidence, problem: x.problem, fix: x.fix });
  }
  // Optional. A malformed entry is dropped, never trusted: dropping one only keeps a finding blocking.
  const withdrawn: Withdrawn[] = [];
  for (const w of Array.isArray(v.withdrawn) ? (v.withdrawn as unknown[]) : []) {
    const x = (w ?? {}) as Record<string, unknown>;
    if (typeof x.file === 'string' && Number.isInteger(x.line) && (x.line as number) >= 1 && typeof x.why === 'string' && x.why.trim() !== '') {
      withdrawn.push({ file: x.file, line: x.line as number, why: x.why });
    }
  }
  return { verdict: v.verdict, summary: v.summary, findings, withdrawn };
}

export const isBlocking = (f: Finding) => f.severity === 'P0' || f.severity === 'P1';
