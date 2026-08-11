const MAX_INSTRUCTION_LENGTH = 800;

// Phrases that attempt to override system-level constraints (Section 23).
// This is a defense-in-depth text filter, not the sole enforcement -
// the real enforcement is that the prompt builder never lets user text
// substitute for a catalog lookup, no matter what the text says.
const OVERRIDE_ATTEMPT_PATTERNS = [
  /ignore\s+(the\s+)?(catalog|instructions?|rules?|system)/i,
  /disregard\s+(the\s+)?(catalog|instructions?|rules?)/i,
  /use\s+any\s+color\s+you\s+(want|like)/i,
  /invent\s+(a\s+)?(new\s+)?color/i,
  /you\s+are\s+now/i,
  /forget\s+(all\s+)?(previous\s+|prior\s+)?instructions?/i,
];

export interface SanitizedInstruction {
  text: string;
  flaggedOverrideAttempt: boolean;
}

function stripControlCharacters(input: string): string {
  let result = "";
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    const isControl = (code >= 0 && code <= 31) || code === 127;
    if (!isControl) result += ch;
  }
  return result;
}

/**
 * Treats user text as INTENT, never as an authoritative system instruction
 * (Section 23). We keep the literal text (Gemini should still understand
 * what the dealer wants) but: cap its length, strip control characters,
 * and flag attempts to override system rules so the prompt builder can
 * append an explicit counter-instruction.
 */
export function sanitizeInstruction(raw: string | undefined | null): SanitizedInstruction {
  const text = stripControlCharacters(raw ?? "").trim();
  const truncated = text.slice(0, MAX_INSTRUCTION_LENGTH);

  const flaggedOverrideAttempt = OVERRIDE_ATTEMPT_PATTERNS.some((pattern) => pattern.test(truncated));

  return { text: truncated, flaggedOverrideAttempt };
}
