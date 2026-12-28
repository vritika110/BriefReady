import type { QuoteSpan, ReviewItem } from '../types/brief.ts';

/**
 * Normalize whitespace solely for locating fuzzy-spaced substrings while
 * returning the EXACT verbatim substring from `rawText`.
 */
export function findExactQuoteSpan(
  rawText: string,
  candidate: string,
  preferredStart?: number
): QuoteSpan | null {
  const trimmed = candidate.trim();
  if (!trimmed || !rawText) return null;

  // 1. Direct case-sensitive lookup (near preferredStart if provided)
  if (typeof preferredStart === 'number' && preferredStart >= 0) {
    const slice = rawText.slice(preferredStart, preferredStart + trimmed.length);
    if (slice === trimmed) {
      return { text: slice, start: preferredStart, end: preferredStart + trimmed.length };
    }
  }

  const directIdx = rawText.indexOf(trimmed);
  if (directIdx !== -1) {
    return { text: rawText.slice(directIdx, directIdx + trimmed.length), start: directIdx, end: directIdx + trimmed.length };
  }

  // 2. Case-insensitive exact lookup
  const lowerRaw = rawText.toLowerCase();
  const lowerCandidate = trimmed.toLowerCase();
  const ciIdx = lowerRaw.indexOf(lowerCandidate);
  if (ciIdx !== -1) {
    return { text: rawText.slice(ciIdx, ciIdx + trimmed.length), start: ciIdx, end: ciIdx + trimmed.length };
  }

  // 3. Whitespace-flexible regex match (still returns verbatim rawText slice)
  const escaped = trimmed
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '\\s+');
  try {
    const re = new RegExp(escaped, 'i');
    const match = re.exec(rawText);
    if (match && match[0]) {
      return {
        text: match[0],
        start: match.index,
        end: match.index + match[0].length,
      };
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Stage 3 — Substring Grounding Gate ("No Receipt = Not Confirmed").
 *
 * Every item labeled `confirmed` (or `unclear`) MUST carry an exact substring
 * quote verified against the immutable raw request. If an item fails
 * verification, it is automatically downgraded to `missing` with an explicit
 * audit note so invented assumptions are never presented as confirmed facts.
 */
export function enforceGroundingGate(
  rawText: string,
  items: ReviewItem[]
): { verified: ReviewItem[]; rejectedCount: number } {
  let rejectedCount = 0;

  const verified = items.map((item) => {
    // Manually approved items edited by the user are allowed to keep userNote.
    if (item.userEdited) return item;
    if (item.status === 'missing') return item;

    if (!item.quote || !item.quote.text.trim()) {
      rejectedCount += 1;
      return {
        ...item,
        status: 'missing' as const,
        quote: undefined,
        groundingNote:
          'Grounding gate blocked “Confirmed”: no verbatim quote found in the original request.',
      };
    }

    const verifiedSpan = findExactQuoteSpan(rawText, item.quote.text, item.quote.start);
    if (!verifiedSpan) {
      rejectedCount += 1;
      return {
        ...item,
        status: 'missing' as const,
        quote: undefined,
        groundingNote:
          'Grounding gate blocked “Confirmed”: quoted phrase could not be verified inside the original request.',
      };
    }

    return {
      ...item,
      quote: verifiedSpan,
    };
  });

  return { verified, rejectedCount };
}

export interface TextSegment {
  text: string;
  start: number;
  end: number;
  itemIds: string[];
  /** Highest-severity status covering this slice: unclear wins over confirmed */
  status: 'plain' | 'confirmed' | 'unclear';
}

/**
 * Split the immutable original request into non-overlapping highlighted segments
 * so inline Confirmed / Unclear spans never break or duplicate characters.
 */
export function buildHighlightedSegments(
  rawText: string,
  items: ReviewItem[]
): TextSegment[] {
  // Only highlight quotes that belong to the original pasted request (round 0 / undefined).
  // Follow-up reply quotes (sourceRound >= 1) use offsets inside the reply transcript,
  // so applying them here would slice original request words mid-character.
  const quoted = items.filter(
    (it): it is ReviewItem & { quote: QuoteSpan } =>
      (it.status === 'confirmed' || it.status === 'unclear') &&
      Boolean(it.quote) &&
      (!it.quote!.sourceRound || it.quote!.sourceRound === 0)
  );

  if (!rawText) return [];
  if (quoted.length === 0) {
    return [{ text: rawText, start: 0, end: rawText.length, itemIds: [], status: 'plain' }];
  }

  const boundaries = new Set<number>([0, rawText.length]);
  for (const item of quoted) {
    const start = Math.max(0, Math.min(rawText.length, item.quote.start));
    const end = Math.max(start, Math.min(rawText.length, item.quote.end));
    if (end > start) {
      boundaries.add(start);
      boundaries.add(end);
    }
  }

  const sorted = Array.from(boundaries).sort((a, b) => a - b);
  const segments: TextSegment[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end <= start) continue;

    const covering = quoted.filter((it) => it.quote.start <= start && it.quote.end >= end);
    const hasUnclear = covering.some((it) => it.status === 'unclear');
    const hasConfirmed = covering.some((it) => it.status === 'confirmed');

    const status: TextSegment['status'] = hasUnclear
      ? 'unclear'
      : hasConfirmed
        ? 'confirmed'
        : 'plain';

    segments.push({
      text: rawText.slice(start, end),
      start,
      end,
      itemIds: covering.map((it) => it.id),
      status,
    });
  }

  return segments;
}
