import { getSlotsForDomain } from '../data/domainTemplates.ts';
import type {
  BriefAnalysis,
  BriefField,
  ChangeLogEntry,
  ChecklistItem,
  ClientQuestion,
  QuoteSpan,
  ReplyChannel,
  ReplyMatchedSlot,
  ReplyRound,
  RequirementCategory,
  ReviewItem,
} from '../types/brief.ts';
import { computeClarityScore } from './analyzer.ts';
import { enforceGroundingGate, findExactQuoteSpan } from './grounding.ts';

let rebriefSeq = 0;
function makeRebriefId(prefix: string): string {
  rebriefSeq += 1;
  return `${prefix}-${rebriefSeq}-${Date.now().toString(36).slice(-4)}`;
}

export function fingerprintText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

interface ReplySlotRule {
  slotKey: string;
  category: RequirementCategory;
  patterns: RegExp[];
  valueFormatter: (match: RegExpExecArray) => string;
}

/**
 * High-precision patterns tailored for follow-up WhatsApp/email client replies
 * where answers are often short fragments (e.g., "40k fixed", "Home, About, Menu",
 * "Launch 20 Feb 2027", "We'll provide text and logo", "2 revision rounds").
 */
const REPLY_SLOT_RULES: ReplySlotRule[] = [
  {
    slotKey: 'pages_or_screens',
    category: 'deliverable',
    patterns: [
      /\b(\d{1,2})\s*(?:\+\s*)?(pages?|screens?|views?|sections?|landing pages?)\b(?:\s*[:\-–—]\s*([^\n.!?]+))?/gi,
      /\b((?:pages?|screens?)\s*[:\-–]\s*[^\n.!?]+)/gi,
    ],
    valueFormatter: (m) => {
      if (m[3]) return `${m[1]} ${m[2]}: ${m[3].trim()}`;
      if (m[2]) return `${m[1]} ${m[2]}`;
      return m[1].trim();
    },
  },
  {
    slotKey: 'core_features',
    category: 'feature',
    patterns: [
      /\b((?:contact|inquiry|enquiry|lead|signup|registration|feedback)\s*form|online\s*(?:booking|ordering|payments?)|booking\s*(?:system|flow|slots?)|search\s*(?:bar|filter|functionality)?|filters?|shopping\s*cart|checkout|wishlist|user\s*(?:profiles?|accounts?|roles?)|login|log\s*in|sign\s*up|authentication|google\s*(?:sign[\s-]?in|oauth)|otp\s*login|reminders?|push\s*notifications?|email\s*notifications?|whatsapp\s*(?:integration|button|chat|notifications?)|payment\s*(?:gateway|integration)|razorpay|stripe|paypal|analytics|blog|cms|live\s*chat|reviews?|ratings?|testimonials?|map\s*embed|pdf\s*export|csv\s*export|role[\s-]*based\s*access|dark\s*mode|calendar\s*sync|admin\s*(?:panel|dashboard))\b/gi,
    ],
    valueFormatter: (m) => m[1].trim().replace(/\s+/g, ' '),
  },
  {
    slotKey: 'timeline',
    category: 'timeline',
    patterns: [
      /\b(?:by|before|on|target(?:\s+(?:date|launch|handoff|delivery))?\s*(?:is|:)?|deadline\s*(?:is|:)?|due\s*(?:by|on)?|launch(?:\s+on|\s+by|\s+date)?\s*(?:is|:)?|handoff\s*(?:on|by)?)\s*((?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?)|(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)|(?:\d{4}-\d{2}-\d{2})|(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4})|(?:\d{1,2}\s+(?:days?|weeks?|months?)))\b/gi,
      /\b(\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?|\d{4}-\d{2}-\d{2})\b/gi,
    ],
    valueFormatter: (m) => `Target: ${m[1].trim()}`,
  },
  {
    slotKey: 'budget',
    category: 'budget',
    patterns: [
      /(?:(?:budget(?:\s+(?:is|around|of|:))?\s*(?:around|approx\.?|about|up\s*to|under|fixed)?\s*)?(?:₹|\$|€|£|\b(?:rs\.?|inr|usd|eur|gbp)\b)\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKlL]\b|\s*(?:thousand|lakh|lakhs)\b)?(?:\s*(?:[-–]|to)\s*(?:₹|\$|€|£|\b(?:rs\.?|inr|usd|eur|gbp)\b)?\s*\d[\d,]*(?:\s*[kKlL]\b)?)?)/gi,
      /\bbudget\s*(?:is|around|of|:)?\s*(\d[\d,]*(?:\.\d+)?\s*[kKlL]\b(?:\s*(?:fixed|total|max|milestone))?)/gi,
    ],
    valueFormatter: (m) =>
      `Budget: ${(m[1] ?? m[0]).replace(/^budget\s*(?:is|around|of|:)?\s*/i, '').trim()}`,
  },
  {
    slotKey: 'content_ownership',
    category: 'content',
    patterns: [
      /\b((?:we|i|our\s+(?:team|marketing\s+lead|designer|writer|client)|the\s+client|my\s+team)(?:['’]ll|\s+will|\s+can)\s+(?:provide|share|send|supply|deliver|handle|write|upload)\s+[^.!?\n;]+(?:\s+and\s+[^.!?\n;]+)?)/gi,
      /\b(content|copy|logo|photos?|images?|assets?)\s+(?:will\s+be\s+|are\s+)(?:provided|shared|sent|supplied|ready)\s*(?:by\s+[^.!?\n;]+)?/gi,
    ],
    valueFormatter: (m) => m[0].trim(),
  },
  {
    slotKey: 'definition_of_done',
    category: 'done_criteria',
    patterns: [
      /\b((?:done|complete|finished|ready)\s+when\s+[^.!?\n]+|(?:acceptance\s+criteria|definition\s+of\s+done)\s*[:\-–]?\s*[^.!?\n]+|\d+\s+revision\s+rounds?(?:\s+included)?|final\s+(?:approval|sign[-\s]?off)\s+(?:by|from)\s+[^.!?\n,]+|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\s+(?:will\s+)?(?:give|handle|do)\s+final\s+(?:approval|sign[-\s]?off))/gi,
    ],
    valueFormatter: (m) => m[0].trim(),
  },
  {
    slotKey: 'target_audience',
    category: 'audience',
    patterns: [
      /\b((?:primary\s+)?(?:target\s+)?audience\s*(?:is|:)\s*[^.!?\n]+|(?:for|targeting)\s+(?:gen[-\s]?z(?:\s+users)?|students?|parents?|tutors?|teachers?|freelancers?|doctors?|patients?|small\s+businesses?|local\s+customers?|b2b\s+buyers?|b2c\s+customers?|startups?|travelers?|shoppers?|fitness\s+enthusiasts?|elderly\s+users?|kids?|teams?|agencies|homeowners?|pet\s+owners?|cafes?|restaurants?)(?:\s+in\s+[\w\s]+)?)/gi,
      /\b(?:main|primary|#1)\s+goal\s*(?:is|:)\s*([^.!?\n]+)/gi,
    ],
    valueFormatter: (m) => m[0].trim(),
  },
  {
    slotKey: 'platforms_or_tech',
    category: 'technical',
    patterns: [
      /\b((?:already\s+have|have\s+(?:a|our)|use|using|host(?:ed)?\s+on|deploy\s+on|build\s+(?:with|in|on))\s+(?:a\s+)?(?:domain|hosting|wordpress|webflow|shopify|wix|squarespace|react|next\.?js|vue|angular|flutter|react\s*native|firebase|supabase|vercel|netlify|aws|hostinger|godaddy|namecheap|cloudflare)[^.!?\n,;]*)/gi,
      /\b(wordpress|webflow|shopify|wix|squarespace|react|next\.?js|vue|angular|flutter|react\s*native|swift|kotlin|firebase|supabase|fastapi|node\.?js|vercel|netlify|aws|hostinger|godaddy)\b/gi,
    ],
    valueFormatter: (m) => m[0].trim(),
  },
  {
    slotKey: 'app_platforms',
    category: 'technical',
    patterns: [
      /\b(ios\s+and\s+android|android\s+and\s+ios|both\s+ios\s+and\s+android|both\s+platforms|android\s+only|ios\s+only|cross[-\s]?platform|flutter|react\s*native)\b/gi,
    ],
    valueFormatter: (m) => m[0].trim(),
  },
  {
    slotKey: 'design_references',
    category: 'design',
    patterns: [
      /(https?:\/\/[^\s,;)"]+)/gi,
      /\b(brand\s+(?:guide(?:lines)?|colors?|book|kit)|color\s+palette\s*[:\-–]?\s*[^.!?\n]+|ref(?:erence)?(?:s|\s+sites?)?\s*[:\-–]\s*[^.!?\n]+|#[0-9a-fA-F]{6})\b/gi,
    ],
    valueFormatter: (m) => m[0].trim(),
  },
  {
    slotKey: 'design_deliverable_format',
    category: 'deliverable',
    patterns: [
      /\b(editable\s+figma\s+(?:file|prototype|designs?)|figma\s+(?:file|prototype|link)|sketch\s+file|adobe\s+xd|canva|html\/css\s+handoff|svg\/png\s+exports?)\b/gi,
    ],
    valueFormatter: (m) => m[0].trim(),
  },
  {
    slotKey: 'maintenance_handoff',
    category: 'responsibility',
    patterns: [
      /\b((?:we|our\s+team|i)(?:['’]ll|\s+will)\s+(?:manage|handle)\s+(?:updates?|maintenance|edits?)[^.!?\n]*|handoff\s+guide|monthly\s+(?:maintenance|retainer|support)|ongoing\s+support(?:\s+for\s+\d+\s+\w+)?|no\s+ongoing\s+maintenance)\b/gi,
    ],
    valueFormatter: (m) => m[0].trim(),
  },
];

/**
 * Determine which previously-flagged unclear terms are clearly resolved by
 * newly confirmed slots in the reply (e.g., naming exact pages clarifies "few pages",
 * sharing reference URLs clarifies "modern", giving a calendar date clarifies "ASAP").
 */
function shouldResolveUnclearItem(
  item: ReviewItem,
  promotedSlots: Set<string>,
  replyText: string
): QuoteSpan | null {
  if (item.status !== 'unclear' || !item.quote) return null;
  const qLower = item.quote.text.toLowerCase();

  // Timeline vagueness resolved by concrete date/timeline
  if (
    promotedSlots.has('timeline') &&
    /(asap|quickly|soon|urgent|next week|this week|fast|rush|immediately|tbd)/.test(qLower)
  ) {
    const m = /\b(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:days?|weeks?|months?))\b/i.exec(replyText);
    return m ? findExactQuoteSpan(replyText, m[0], m.index) : null;
  }

  // Scope/simplicity vagueness resolved by explicit pages or features
  if (
    (promotedSlots.has('pages_or_screens') || promotedSlots.has('core_features')) &&
    /(simple|basic|few pages|some |couple of|standard|typical|minimal|etc)/.test(qLower)
  ) {
    const m = /\b(?:\d{1,2}\s+(?:pages?|screens?|views?|sections?)|(?:pages?|screens?)\s*[:\-–]\s*[^\n.!?]+)\b/i.exec(replyText);
    if (m) return findExactQuoteSpan(replyText, m[0], m.index);
  }

  // Visual style vagueness resolved by explicit reference link or brand guide
  if (
    promotedSlots.has('design_references') &&
    /(modern|clean|sleek|professional|attractive|nice|cool|eye-catching|fresh|stunning|trendy|premium|fancy|vibrant|polished|similar to)/.test(qLower)
  ) {
    const m = /(https?:\/\/[^\s,;)]+|brand\s+guide(?:lines)?|#[0-9a-fA-F]{6}|ref(?:erence)?s?\s*[:\-–]\s*[^\n.!?]+)/i.exec(replyText);
    if (m) return findExactQuoteSpan(replyText, m[0], m.index);
  }

  // Budget vagueness resolved by explicit numeric budget
  if (
    promotedSlots.has('budget') &&
    /(affordable|cheap|budget|low cost|reasonable|fair price)/.test(qLower)
  ) {
    const m = /(?:₹|\$|€|£|\b(?:rs\.?|inr|usd|eur|gbp)\b)\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKlL]\b)?/i.exec(replyText);
    if (m) return findExactQuoteSpan(replyText, m[0], m.index);
  }

  // "User-friendly" / "intuitive" resolved by explicit audience + goal
  if (
    promotedSlots.has('target_audience') &&
    /(user-friendly|intuitive|easy to use)/.test(qLower)
  ) {
    const m = /\b(?:audience|for|targeting)\s+[^.!?\n]+/i.exec(replyText);
    if (m) return findExactQuoteSpan(replyText, m[0], m.index);
  }

  return null;
}

export interface RebriefResult {
  analysis: BriefAnalysis;
  round: ReplyRound | null;
  duplicate: boolean;
  error?: string;
}

/**
 * Apply a follow-up client reply (WhatsApp / email / chat) to an existing BriefAnalysis.
 *
 * Guarantees:
 *  - Idempotent: identical duplicate replies are detected and skipped cleanly.
 *  - Evidence-first: every promoted slot passes Stage 3 Substring Grounding Gate
 *    against the NEW reply text.
 *  - Auditable: records timestamped ChangeLog entries + immutable ReplyRound +
 *    Before vs. After Clarity Score delta.
 */
export function applyClientReply(
  current: BriefAnalysis,
  rawReplyText: string,
  channel: ReplyChannel = 'whatsapp'
): RebriefResult {
  const replyText = rawReplyText.trim();
  if (replyText.length < 4) {
    return {
      analysis: current,
      round: null,
      duplicate: false,
      error: 'Paste a client reply (at least a few words) to re-brief.',
    };
  }

  const fingerprint = fingerprintText(replyText);
  const existingRounds = current.rounds ?? [];
  const existingLog = current.changeLog ?? [];
  const nowIso = new Date().toISOString();

  // Duplicate guard — prevent double-applying the same message twice
  if (
    fingerprint === fingerprintText(current.rawRequest) ||
    existingRounds.some((r) => r.fingerprint === fingerprint)
  ) {
    const skipLog: ChangeLogEntry = {
      id: makeRebriefId('log'),
      timestamp: nowIso,
      round: existingRounds.length,
      kind: 'duplicate_skipped',
      label: 'Duplicate reply skipped',
      note: 'This exact message was already processed. No duplicate items were created.',
    };
    return {
      analysis: {
        ...current,
        changeLog: [skipLog, ...existingLog],
      },
      round: null,
      duplicate: true,
    };
  }

  const nextRoundNumber = existingRounds.length + 1;
  const beforeScore = current.clarity.score;
  const domainSlots = getSlotsForDomain(current.domain);
  const validSlotKeys = new Set(domainSlots.map((s) => s.slotKey));

  // Extract candidate claims from the follow-up reply
  const candidateItems: ReviewItem[] = [];
  const seenBySlot = new Set<string>();

  for (const rule of REPLY_SLOT_RULES) {
    if (!validSlotKeys.has(rule.slotKey)) continue;
    for (const pattern of rule.patterns) {
      const re = new RegExp(pattern.source, pattern.flags);
      let m: RegExpExecArray | null;
      while ((m = re.exec(replyText)) !== null) {
        const quoteText = m[0].trim();
        if (!quoteText) continue;

        // Avoid tentative clauses inside replies too
        const beforeClause = replyText.slice(Math.max(0, m.index - 20), m.index);
        const afterClause = replyText.slice(m.index + m[0].length, m.index + m[0].length + 20);
        if (
          rule.category === 'feature' &&
          (/\b(?:maybe|possibly|perhaps|might)\b/i.test(beforeClause) ||
            /\b(?:later|if\s+possible|nice\s+to\s+have)\b/i.test(afterClause))
        ) {
          continue;
        }

        // Skip vague "next week" for timeline
        if (rule.slotKey === 'timeline' && /\b(next|this)\s+(week|month)\b/i.test(quoteText)) {
          continue;
        }

        const formattedValue = rule.valueFormatter(m).trim();
        const dedupeKey = `${rule.slotKey}:${fingerprintText(formattedValue)}`;
        if (seenBySlot.has(dedupeKey)) continue;
        seenBySlot.add(dedupeKey);

        candidateItems.push({
          id: makeRebriefId(`r${nextRoundNumber}-cfm`),
          category: rule.category,
          status: 'confirmed',
          title: formattedValue,
          detail: `Confirmed from Round ${nextRoundNumber} client reply (${channel}).`,
          quote: {
            text: quoteText,
            start: m.index,
            end: m.index + m[0].length,
            sourceRound: nextRoundNumber,
          },
          slotKey: rule.slotKey,
          resolvedInRound: nextRoundNumber,
          source: 'reply-verified',
        });
      }
    }
  }

  // Also check explicit named pages list inside the reply (e.g., "Home, Menu, About, Contact")
  const namedPageMatches = Array.from(
    replyText.matchAll(/\b(home|about|menu|contact|pricing|services|faq|portfolio|shop|products|gallery|blog|testimonials)\b/gi)
  );
  const distinctPages = Array.from(
    new Set(namedPageMatches.map((m) => m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()))
  );
  if (
    distinctPages.length >= 2 &&
    !candidateItems.some((c) => c.slotKey === 'pages_or_screens')
  ) {
    const firstMatch = namedPageMatches[0];
    const lastMatch = namedPageMatches[namedPageMatches.length - 1];
    const startIdx = firstMatch.index ?? 0;
    const endIdx = (lastMatch.index ?? startIdx) + lastMatch[0].length;
    const spanText = replyText.slice(startIdx, endIdx);
    candidateItems.push({
      id: makeRebriefId(`r${nextRoundNumber}-pages`),
      category: 'deliverable',
      status: 'confirmed',
      title: `Pages: ${distinctPages.join(', ')}`,
      detail: `Confirmed page list from Round ${nextRoundNumber} client reply.`,
      quote: {
        text: spanText,
        start: startIdx,
        end: endIdx,
        sourceRound: nextRoundNumber,
      },
      slotKey: 'pages_or_screens',
      resolvedInRound: nextRoundNumber,
      source: 'reply-verified',
    });
  }

  // Stage 3 Substring Grounding Gate against the NEW reply text
  const { verified: verifiedCandidates, rejectedCount } = enforceGroundingGate(
    replyText,
    candidateItems
  );
  const groundedConfirmed = verifiedCandidates.filter((it) => it.status === 'confirmed');

  // Group grounded answers by slotKey and remove overlapping sub-span duplicates
  // (e.g., "5 pages: Home, About..." already subsumes "pages: Home, About...")
  const bySlot = new Map<string, ReviewItem[]>();
  for (const item of groundedConfirmed) {
    if (!item.slotKey) continue;
    const list = bySlot.get(item.slotKey) ?? [];
    list.push(item);
    bySlot.set(item.slotKey, list);
  }
  const dedupedConfirmed: ReviewItem[] = [];
  for (const [slotKey, list] of bySlot.entries()) {
    const sorted = [...list].sort(
      (a, b) => (b.quote?.text.length ?? 0) - (a.quote?.text.length ?? 0)
    );
    const kept: ReviewItem[] = [];
    for (const candidate of sorted) {
      const cq = candidate.quote;
      const subsumed = kept.some((existing) => {
        const eq = existing.quote;
        if (!cq || !eq) return false;
        const overlapSpan = cq.start >= eq.start && cq.end <= eq.end;
        const overlapText = fingerprintText(eq.text).includes(fingerprintText(cq.text));
        return overlapSpan || overlapText;
      });
      if (!subsumed) kept.push(candidate);
    }
    bySlot.set(slotKey, kept);
    dedupedConfirmed.push(...kept);
  }

  const promotedSlots = new Set<string>();
  const matchedSlots: ReplyMatchedSlot[] = [];
  const newLogEntries: ChangeLogEntry[] = [];

  // Update BriefFields & ReviewItems for matched slots
  let updatedItems: ReviewItem[] = [...current.items];
  const updatedBriefFields: BriefField[] = current.briefFields.map((field) => {
    const hits = bySlot.get(field.slotKey);
    if (!hits || hits.length === 0) return field;

    const combinedValue = Array.from(new Set(hits.map((h) => h.title))).join('; ');
    const primaryQuote: QuoteSpan = {
      ...hits[0].quote!,
      sourceRound: nextRoundNumber,
    };

    // Only treat as a promotion/update if it wasn't already identical
    if (
      field.status === 'confirmed' &&
      fingerprintText(field.value).includes(fingerprintText(combinedValue))
    ) {
      return field;
    }

    promotedSlots.add(field.slotKey);
    matchedSlots.push({
      slotKey: field.slotKey,
      label: field.label,
      previousStatus: field.status,
      previousValue: field.value,
      newValue: combinedValue,
      quote: primaryQuote,
    });

    // Replace existing missing item for this slot or keep confirmed items
    updatedItems = updatedItems.map((it) => {
      if (it.slotKey === field.slotKey && it.status === 'missing') {
        return {
          ...it,
          status: 'confirmed' as const,
          title: `${field.label}: ${combinedValue}`,
          detail: `Resolved in Round ${nextRoundNumber} (${channel} reply) with verbatim quote.`,
          quote: primaryQuote,
          resolvedInRound: nextRoundNumber,
          source: 'reply-verified' as const,
          clarificationHint: undefined,
        };
      }
      return it;
    });

    // If the slot wasn't in `updatedItems` as missing (e.g., already confirmed & expanded), append new confirmed evidence card
    const alreadyUpdatedInList = updatedItems.some(
      (it) => it.slotKey === field.slotKey && it.resolvedInRound === nextRoundNumber
    );
    if (!alreadyUpdatedInList) {
      updatedItems.push({
        id: makeRebriefId(`r${nextRoundNumber}-item`),
        category: hits[0].category,
        status: 'confirmed',
        title: `${field.label}: ${combinedValue}`,
        detail: `Added/updated in Round ${nextRoundNumber} (${channel} reply) with verbatim quote.`,
        quote: primaryQuote,
        slotKey: field.slotKey,
        resolvedInRound: nextRoundNumber,
        source: 'reply-verified',
      });
    }

    newLogEntries.push({
      id: makeRebriefId('log'),
      timestamp: nowIso,
      round: nextRoundNumber,
      kind: 'slot_promoted',
      label: `Confirmed “${field.label}”`,
      before: `${field.status.toUpperCase()}: ${field.value}`,
      after: `CONFIRMED: ${combinedValue}`,
      quote: primaryQuote.text,
    });

    return {
      ...field,
      value: combinedValue,
      status: 'confirmed',
      quote: primaryQuote,
      resolvedInRound: nextRoundNumber,
    };
  });

  // Resolve previously unclear wording cards when the reply explicitly defines them
  const resolvedUnclearQuotes: string[] = [];
  updatedItems = updatedItems.map((item) => {
    const resolvingQuote = shouldResolveUnclearItem(item, promotedSlots, replyText);
    if (!resolvingQuote) return item;
    const quoteWithRound: QuoteSpan = {
      ...resolvingQuote,
      sourceRound: nextRoundNumber,
    };
    const oldQuote = item.quote?.text ?? item.title;
    resolvedUnclearQuotes.push(oldQuote);

    newLogEntries.push({
      id: makeRebriefId('log'),
      timestamp: nowIso,
      round: nextRoundNumber,
      kind: 'unclear_resolved',
      label: `Clarified “${oldQuote}”`,
      before: `UNCLEAR: ${oldQuote}`,
      after: `CONFIRMED via Round ${nextRoundNumber} reply`,
      quote: quoteWithRound.text,
    });

    return {
      ...item,
      status: 'confirmed' as const,
      title: `Clarified “${oldQuote}”`,
      detail: `Original vague phrase resolved using client's Round ${nextRoundNumber} reply quote.`,
      quote: quoteWithRound,
      resolvedInRound: nextRoundNumber,
      source: 'reply-verified' as const,
      clarificationHint: undefined,
    };
  });

  // Sync checklist: promote TBC rows matching promoted slots & add new deliverable/feature rows
  const slotToChecklistRegex: Record<string, RegExp> = {
    pages_or_screens: /pages\s*\/\s*screens/i,
    core_features: /v1\s+core\s+feature\s+scope/i,
    content_ownership: /copy,\s*logo\s*&\s*media\s*assets/i,
    timeline: /launch\s+deadline\s*&\s*milestones/i,
    definition_of_done: /acceptance\s+criteria\s*&\s*sign-off/i,
  };

  const updatedChecklist: ChecklistItem[] = current.checklist.map((row) => {
    for (const slotKey of promotedSlots) {
      const re = slotToChecklistRegex[slotKey];
      if (re && re.test(row.label) && row.status === 'tbc') {
        const hit = bySlot.get(slotKey)?.[0];
        return {
          ...row,
          label: `${row.label.replace(/\s*\(To be confirmed\)/i, '')} — ${hit?.title ?? 'Confirmed'}`,
          status: 'confirmed' as const,
          quote: hit?.quote,
          resolvedInRound: nextRoundNumber,
        };
      }
    }
    return row;
  });

  const newDeliverables: string[] = [];
  const existingChecklistLower = new Set(updatedChecklist.map((c) => fingerprintText(c.label)));
  for (const item of dedupedConfirmed) {
    if (item.category === 'feature' || item.category === 'deliverable') {
      const fp = fingerprintText(item.title);
      if (!existingChecklistLower.has(fp)) {
        existingChecklistLower.add(fp);
        newDeliverables.push(item.title);
        updatedChecklist.push({
          id: makeRebriefId(`r${nextRoundNumber}-chk`),
          label: item.title,
          status: 'confirmed',
          checked: false,
          quote: item.quote,
          resolvedInRound: nextRoundNumber,
        });
      }
    }
  }

  // Auto-uncheck questions that are now answered by the reply
  let answeredQuestionsCount = 0;
  const resolvedUnclearSet = new Set(resolvedUnclearQuotes.map((q) => q.toLowerCase()));
  const updatedQuestions: ClientQuestion[] = current.questions.map((q) => {
    if (!q.include) return q;
    const topicLower = q.topic.toLowerCase();
    const matchedPromotedSlot = domainSlots.find(
      (s) => promotedSlots.has(s.slotKey) && topicLower.includes(s.label.toLowerCase().slice(0, 12))
    );
    const matchedResolvedUnclear =
      q.sourceQuote && resolvedUnclearSet.has(q.sourceQuote.toLowerCase());

    if (matchedPromotedSlot || matchedResolvedUnclear) {
      answeredQuestionsCount += 1;
      return {
        ...q,
        include: false,
        answeredInRound: nextRoundNumber,
      };
    }
    return q;
  });

  // Recalculate Clarity Score with the updated items
  const resolvedSlotsSet = new Set(
    updatedBriefFields
      .filter((f) => f.status === 'confirmed')
      .map((f) => f.slotKey)
  );
  const newClarity = computeClarityScore(
    current.domain,
    updatedItems,
    resolvedSlotsSet,
    current.clarity.rejectedUnverifiedCount + rejectedCount
  );

  const scoreDelta = newClarity.score - beforeScore;

  const roundRecord: ReplyRound = {
    roundNumber: nextRoundNumber,
    receivedAt: nowIso,
    channel,
    replyText,
    fingerprint,
    beforeScore,
    afterScore: newClarity.score,
    scoreDelta,
    matchedSlots,
    resolvedUnclearQuotes,
    newDeliverables,
    rejectedClaimsCount: rejectedCount,
    answeredQuestionsCount,
  };

  newLogEntries.unshift({
    id: makeRebriefId('log'),
    timestamp: nowIso,
    round: nextRoundNumber,
    kind: 'reply_applied',
    label: `Round ${nextRoundNumber} ${channel} reply applied`,
    before: `Clarity ${beforeScore}/100`,
    after: `Clarity ${newClarity.score}/100 (${scoreDelta >= 0 ? '+' : ''}${scoreDelta})`,
    note: `${matchedSlots.length} slot(s) promoted, ${resolvedUnclearQuotes.length} vague phrase(s) clarified, ${answeredQuestionsCount} question(s) auto-closed.`,
  });

  if (rejectedCount > 0) {
    newLogEntries.unshift({
      id: makeRebriefId('log'),
      timestamp: nowIso,
      round: nextRoundNumber,
      kind: 'llm_rejected',
      label: `Grounding Gate blocked ${rejectedCount} unverified claim(s)`,
      note: 'No claim is promoted to Confirmed without an exact verbatim substring quote.',
    });
  }

  return {
    analysis: {
      ...current,
      items: updatedItems,
      briefFields: updatedBriefFields,
      checklist: updatedChecklist,
      questions: updatedQuestions,
      clarity: newClarity,
      rounds: [...existingRounds, roundRecord],
      changeLog: [...newLogEntries, ...existingLog],
    },
    round: roundRecord,
    duplicate: false,
  };
}
