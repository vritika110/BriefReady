import type { PiiEntity, PiiRedactionResult } from '../types/brief.ts';

export interface ScrubberOptions {
  maskEmails?: boolean;
  maskPhones?: boolean;
  maskUrls?: boolean;
  maskNames?: boolean;
  customTerms?: string[];
}

const DEFAULT_OPTIONS: Required<Omit<ScrubberOptions, 'customTerms'>> = {
  maskEmails: true,
  maskPhones: true,
  maskUrls: true,
  maskNames: true,
};

/**
 * Common non-name words that frequently appear after greetings/prepositions
 * inside informal freelance requests and must NOT be falsely masked as names.
 */
const NAME_STOPLIST = new Set([
  'team', 'all', 'everyone', 'there', 'guys', 'folks', 'friend', 'friends',
  'sir', 'madam', 'maam', 'client', 'partner', 'admin', 'support', 'sales',
  'info', 'hello', 'hey', 'hi', 'dear', 'thanks', 'thank', 'regards', 'best',
  'cheers', 'warm', 'sincerely', 'website', 'webapp', 'app', 'project', 'brand',
  'design', 'bakery', 'clinic', 'studio', 'store', 'shop', 'company', 'startup',
  'business', 'agency', 'school', 'college', 'monday', 'tuesday', 'wednesday',
  'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'march',
  'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november',
  'december', 'asap', 'urgent', 'figma', 'react', 'wordpress', 'shopify',
  'android', 'ios', 'flutter', 'home', 'about', 'menu', 'contact', 'pricing',
  'looking', 'building', 'need', 'want', 'happy', 'ready', 'sorry', 'quick',
  'please', 'let', 'will', 'can', 'could', 'would', 'should', 'we', 'our', 'your',
  'this', 'that', 'here', 'just', 'also', 'soon', 'later', 'today', 'tomorrow',
]);

interface PendingSpan {
  start: number;
  end: number;
  category: PiiEntity['category'];
  original: string;
}

function isLikelyPersonName(candidate: string): boolean {
  const cleaned = candidate.trim().replace(/[.,!?;:]+$/, '');
  if (cleaned.length < 2 || cleaned.length > 48) return false;
  const words = cleaned.split(/\s+/);
  if (words.length > 3) return false;
  for (const word of words) {
    if (!/^[A-Z][a-zA-Z'-]{1,20}$/.test(word)) return false;
    if (NAME_STOPLIST.has(word.toLowerCase())) return false;
  }
  return true;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isPhoneCandidate(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  // Ignore short numbers (e.g., page counts, years 2027, ₹25,000) and require phone length
  if (digits.length < 10 || digits.length > 15) return false;
  // Exclude pure ISO dates like 2027-01-15
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return false;
  return true;
}

function addNonOverlapping(spans: PendingSpan[], candidate: PendingSpan) {
  if (candidate.end <= candidate.start) return;
  for (const existing of spans) {
    if (candidate.start < existing.end && candidate.end > existing.start) {
      return;
    }
  }
  spans.push(candidate);
}

/**
 * Client-side PII Scrubber.
 *
 * Replaces emails, phone numbers, URLs, personal names (in greetings, sign-offs,
 * introductions, and titled mentions), and optional custom sensitive terms with
 * deterministic reversible tokens (`[EMAIL_1]`, `[PHONE_1]`, `[URL_1]`, `[NAME_1]`).
 *
 * The reversible `tokenMap` stays strictly in the user's browser — only `redactedText`
 * is ever transmitted to the optional FastAPI LLM backend.
 */
export function scrubPii(
  input: string,
  options: ScrubberOptions = {}
): PiiRedactionResult {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const countsByCategory: Record<PiiEntity['category'], number> = {
    email: 0,
    phone: 0,
    url: 0,
    name: 0,
    custom: 0,
  };

  if (!input) {
    return {
      originalText: '',
      redactedText: '',
      entities: [],
      tokenMap: {},
      totalReplacements: 0,
      countsByCategory,
    };
  }

  const spans: PendingSpan[] = [];

  // 1. Emails (highest priority so custom terms/URLs never split an email address)
  if (opts.maskEmails) {
    const emailRe = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
    let m: RegExpExecArray | null;
    while ((m = emailRe.exec(input)) !== null) {
      addNonOverlapping(spans, {
        start: m.index,
        end: m.index + m[0].length,
        category: 'email',
        original: m[0],
      });
    }
  }

  // 2. URLs (http/https, www., or explicit domain links like acme.in/brief)
  if (opts.maskUrls) {
    const urlRe =
      /\b(?:https?:\/\/[^\s<>"')\]}]+|www\.[^\s<>"')\]}]+|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|in|org|net|io|co|ai|app|dev|edu|gov|me|biz)(?:\/[^\s<>"')\]}]*)?)/gi;
    let m: RegExpExecArray | null;
    while ((m = urlRe.exec(input)) !== null) {
      // Strip trailing punctuation like comma/period/semicolon
      let matchText = m[0];
      while (/[.,;:!?)]$/.test(matchText)) {
        matchText = matchText.slice(0, -1);
      }
      if (!matchText) continue;
      // Avoid flagging file extensions like "Node.js" or "Next.js"
      if (/\.(js|ts|py|md|json|css|html|png|jpg|svg|pdf)$/i.test(matchText)) continue;
      addNonOverlapping(spans, {
        start: m.index,
        end: m.index + matchText.length,
        category: 'url',
        original: matchText,
      });
    }
  }

  // 3. Phone numbers (Indian +91, international, dashed/spaced 10-15 digit numbers)
  if (opts.maskPhones) {
    const phoneRe = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,5}[\s.-]?\d{3,5}(?:[\s.-]?\d{2,4})?/g;
    let m: RegExpExecArray | null;
    while ((m = phoneRe.exec(input)) !== null) {
      const candidate = m[0].trim();
      if (!isPhoneCandidate(candidate)) continue;
      // Skip currency amounts like "25,000" or prefixed by currency symbol
      const beforeChar = input.slice(Math.max(0, m.index - 2), m.index);
      if (/[₹$€£]/.test(beforeChar)) continue;
      const trimStart = m.index + m[0].indexOf(candidate);
      addNonOverlapping(spans, {
        start: trimStart,
        end: trimStart + candidate.length,
        category: 'phone',
        original: candidate,
      });
    }
  }

  // 4. Custom user-specified terms (after structured emails/URLs/phones so they stay intact)
  const customTerms = (options.customTerms ?? [])
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length);

  for (const term of customTerms) {
    const re = new RegExp(escapeRegExp(term), 'gi');
    let m: RegExpExecArray | null;
    while ((m = re.exec(input)) !== null) {
      addNonOverlapping(spans, {
        start: m.index,
        end: m.index + m[0].length,
        category: 'custom',
        original: m[0],
      });
    }
  }

  // 5. Personal names (high-precision contextual patterns so project terms aren't mangled)
  if (opts.maskNames) {
    const namePatterns: Array<{ re: RegExp; group: number }> = [
      // Titles: Mr. Sharma, Ms. Priya Nair, Dr. Verma
      { re: /\b(?:Mr|Mrs|Ms|Miss|Dr|Prof)\.?\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)\b/g, group: 1 },
      // Self-introductions: "I'm Priya Sharma", "This is Rohan", "my name is Ananya Rao"
      { re: /\b(?:I['’]m|I\s+am|this\s+is|my\s+name\s+is)\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)\b/g, group: 1 },
      // Direct contact: "ask for Neha", "contact Vikram", "approved by Sakshi Phad", "ping Karan"
      { re: /\b(?:contact|ask\s+for|approved\s+by|signed\s+by|cc|attn:?|from|ping|call|email)\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)\b/g, group: 1 },
      // Explicit labels: "Client: Priya Sharma", "Name: Rohan Verma", "Owner: ..."
      { re: /\b(?:Name|Client|Owner|Approver|Founder|Manager|Lead)\s*:\s*([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)\b/g, group: 1 },
      // Email/chat sign-offs: "Thanks,\nPriya Sharma", "Best regards, Rohan Mehta"
      { re: /(?:^|\n)\s*(?:thanks(?:\s*(?:&|and)\s*regards)?|best(?:\s+regards)?|warm\s+regards|kind\s+regards|regards|cheers|sincerely|yours\s+truly)[,!\s]+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)\s*(?=$|\n|,|\.|!)/gim, group: 1 },
      // Greetings with explicit recipient name: "Hi Priya,", "Hey Rohan -"
      { re: /(?:^|\n)\s*(?:hi|hey|hello|dear)\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)\s*[,!—-]/gim, group: 1 },
    ];

    for (const { re, group } of namePatterns) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(input)) !== null) {
        const rawName = m[group];
        if (!rawName || !isLikelyPersonName(rawName)) continue;
        const offsetInFull = m[0].indexOf(rawName);
        if (offsetInFull === -1) continue;
        const start = m.index + offsetInFull;
        addNonOverlapping(spans, {
          start,
          end: start + rawName.length,
          category: 'name',
          original: rawName,
        });
      }
    }
  }

  // Sort spans strictly in reading order
  spans.sort((a, b) => a.start - b.start);

  const valueToToken = new Map<string, string>();
  const tokenMap: Record<string, string> = {};
  const entityRecords = new Map<string, PiiEntity>();
  const categoryIndex: Record<PiiEntity['category'], number> = {
    email: 0,
    phone: 0,
    url: 0,
    name: 0,
    custom: 0,
  };

  let redactedText = '';
  let cursor = 0;

  for (const span of spans) {
    if (span.start < cursor) continue;
    const normKey = `${span.category}:${span.original.toLowerCase()}`;
    let token = valueToToken.get(normKey);

    if (!token) {
      categoryIndex[span.category] += 1;
      const prefix = span.category.toUpperCase();
      token = `[${prefix}_${categoryIndex[span.category]}]`;
      valueToToken.set(normKey, token);
      tokenMap[token] = span.original;
      entityRecords.set(token, {
        token,
        category: span.category,
        original: span.original,
        count: 1,
      });
      countsByCategory[span.category] += 1;
    } else {
      const existing = entityRecords.get(token);
      if (existing) existing.count += 1;
    }

    redactedText += input.slice(cursor, span.start) + token;
    cursor = span.end;
  }

  redactedText += input.slice(cursor);

  return {
    originalText: input,
    redactedText,
    entities: Array.from(entityRecords.values()),
    tokenMap,
    totalReplacements: spans.length,
    countsByCategory,
  };
}

/**
 * Restore reversible PII tokens back to their original values strictly inside the browser.
 */
export function restorePiiTokens(
  text: string,
  tokenMap: Record<string, string>
): string {
  if (!text) return text;
  let output = text;
  for (const [token, original] of Object.entries(tokenMap)) {
    if (output.includes(token)) {
      output = output.split(token).join(original);
    }
  }
  return output;
}
