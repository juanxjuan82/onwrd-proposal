export const SUBMISSION_TYPES = ["eoi", "rfp", "rfq", "unknown"] as const;
export type SubmissionType = (typeof SUBMISSION_TYPES)[number];

export function isSubmissionType(value: unknown): value is SubmissionType {
  return typeof value === "string" &&
    (SUBMISSION_TYPES as readonly string[]).includes(value);
}

/** Prefer the more specific EOI/RFQ signal before the generic RFP signal. */
export function classifySubmissionType(text: string): SubmissionType {
  const source = text.toLowerCase();
  if (/\b(expression(?:s)? of interest|eoi|reoi|request for qualifications|statement of qualifications|shortlist(?:ing)?|prequalification)\b/i.test(source)) {
    return "eoi";
  }
  if (/\b(request for quotation|request for quote|rfq|quotation|price quotation|quote submission)\b/i.test(source)) {
    return "rfq";
  }
  if (/\b(request for proposals?|rfp|technical proposal|financial proposal|terms of reference|tor)\b/i.test(source)) {
    return "rfp";
  }
  return "unknown";
}

export function extractSubmissionPageLimit(text: string): number | null {
  const patterns = [
    /(?:shall|must|should)\s+not\s+exceed\s+(\d{1,3})\s+pages?\b/i,
    /(?:no more than|not more than|maximum(?: of)?|up to)\s+(\d{1,3})\s+pages?\b/i,
    /\bpage limit\s*[:=]?\s*(\d{1,3})\b/i,
    /\b(\d{1,3})\s+pages?\s+(?:maximum|max)\b/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return Number(match[1]);
  }
  return null;
}
