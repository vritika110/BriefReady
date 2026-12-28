import { getSlotsForDomain } from '../data/domainTemplates.ts';
import { VAGUE_TERMS } from '../data/lexicon.ts';
import type {
  BriefAnalysis,
  BriefField,
  ChecklistItem,
  ClarityBreakdown,
  ClientQuestion,
  ProjectDomain,
  QuestionPriority,
  QuoteSpan,
  RequirementCategory,
  ReviewItem,
} from '../types/brief.ts';
import { enforceGroundingGate, findExactQuoteSpan } from './grounding.ts';

let idCounter = 0;
function makeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}-${Date.now().toString(36).slice(-4)}`;
}

const TBC = 'To be confirmed';

interface MatchRule {
  slotKey?: string;
  category: RequirementCategory;
  titlePrefix: string;
  pattern: RegExp;
  labelFormatter?: (match: RegExpExecArray) => string;
  detailFormatter?: (match: RegExpExecArray) => string;
}

const EXTRACTION_RULES: MatchRule[] = [
  // Explicit page / screen counts and names
  {
    slotKey: 'pages_or_screens',
    category: 'deliverable',
    titlePrefix: 'Page / Screen Count',
    pattern: /\b(\d{1,2})\s*(?:\+\s*)?(pages?|screens?|views?|sections?|landing pages?)\b(?:\s*[:\-–]\s*([^\n.!?]+))?/gi,
    labelFormatter: (m) => `${m[1]} ${m[2]}${m[3] ? `: ${m[3].trim()}` : ''}`,
    detailFormatter: (m) =>
      m[3]
        ? `Client specified ${m[1]} ${m[2]} (${m[3].trim()}).`
        : `Client explicitly requested ${m[1]} ${m[2]}. Confirm exact page names if not listed.`,
  },
  // Named deliverable types
  {
    category: 'deliverable',
    titlePrefix: 'Core Deliverable',
    pattern:
      /\b((?:e-?commerce\s+|portfolio\s+|business\s+|company\s+|marketing\s+|bakery\s+|restaurant\s+|agency\s+)?(?:website|web\s*app(?:lication)?|mobile\s*app|landing\s*page|admin\s*(?:panel|dashboard)|dashboard|portal|figma\s*(?:file|prototype|designs?)|onboarding\s*screens?|logo|brand\s*(?:kit|identity|guide)|pitch\s*deck))\b/gi,
    labelFormatter: (m) => titleCase(m[1].trim()),
    detailFormatter: (m) => `Explicitly requested deliverable: ${m[1].trim()}.`,
  },
  // Explicit features
  {
    slotKey: 'core_features',
    category: 'feature',
    titlePrefix: 'Requested Feature',
    pattern:
      /\b((?:contact|inquiry|enquiry|lead|signup|registration|feedback)\s*form|online\s*(?:booking|ordering|payments?)|booking\s*(?:system|flow|a\s+slot|slots?)|search\s*(?:bar|filter|functionality)?|filters?|shopping\s*cart|checkout|wishlist|user\s*(?:profiles?|accounts?|roles?)|login|log\s*in|sign\s*up|authentication|google\s*(?:sign[\s-]?in|oauth)|otp\s*login|reminders?|push\s*notifications?|email\s*notifications?|whatsapp\s*(?:integration|button|chat|notifications?)|payment\s*(?:gateway|integration)|razorpay|stripe|paypal|analytics|blog|cms|live\s*chat|reviews?|ratings?|testimonials?|map\s*embed|find\s+tutors|book\s+a\s+slot|get\s+reminders|recommendations?)\b/gi,
    labelFormatter: (m) => titleCase(m[1].trim()),
    detailFormatter: (m) => `Feature explicitly mentioned in the request: “${m[1].trim()}”.`,
  },
  // Explicit calendar dates & deadlines (excludes vague ASAP/soon/quickly)
  {
    slotKey: 'timeline',
    category: 'timeline',
    titlePrefix: 'Target Date / Deadline',
    pattern:
      /\b(?:by|before|on|target(?:\s+(?:date|launch|handoff|delivery))?\s*(?:is|:)?|deadline\s*(?:is|:)?|due\s*(?:by|on|in)?|launch(?:\s+on|\s+by|\s+in)?)\s+((?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?)|(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)|(?:\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?)|(?:\d{4}-\d{2}-\d{2})|(?:\d{1,2}\s+(?:days?|weeks?|months?)))\b/gi,
    labelFormatter: (m) => `Target: ${m[1].trim()}`,
    detailFormatter: (m) => `Explicit schedule stated by client: ${m[1].trim()}.`,
  },
  // Explicit budget amounts (must include digits after currency token)
  {
    slotKey: 'budget',
    category: 'budget',
    titlePrefix: 'Stated Budget',
    pattern:
      /(?:(?:budget(?:\s+(?:is|around|of|:))?\s*(?:around|approx\.?|about|up\s*to|under)?\s*)?(?:₹|\$|€|£|\b(?:rs\.?|inr|usd|eur|gbp)\b)\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKlL]\b|\s*(?:thousand|lakh|lakhs)\b)?(?:\s*(?:[-–]|to)\s*(?:₹|\$|€|£|\b(?:rs\.?|inr|usd|eur|gbp)\b)?\s*\d[\d,]*(?:\s*[kKlL]\b)?)?)/gi,
    labelFormatter: (m) => `Budget: ${m[0].replace(/^budget\s*(?:is|around|of|:)?\s*/i, '').trim()}`,
    detailFormatter: (m) => `Explicit budget mentioned in the request: ${m[0].trim()}.`,
  },
  // Content / asset ownership
  {
    slotKey: 'content_ownership',
    category: 'content',
    titlePrefix: 'Content / Asset Responsibility',
    pattern:
      /\b((?:we|i|our\s+(?:team|marketing\s+lead|designer|writer|client)|the\s+client)\s+will\s+(?:provide|share|send|supply|deliver|handle|write|upload)\s+[^.!?\n,;]+(?:\s+and\s+[^.!?\n,;]+)?)/gi,
    labelFormatter: (m) => truncate(m[1].trim(), 64),
    detailFormatter: () => `Responsibility explicitly assigned in the request.`,
  },
  // Target audience
  {
    slotKey: 'target_audience',
    category: 'audience',
    titlePrefix: 'Target Audience',
    pattern:
      /\b((?:for|targeting|where)\s+(?:gen[-\s]?z(?:\s+users)?|students?|parents?|tutors?|teachers?|freelancers?|doctors?|patients?|small\s+businesses?|local\s+customers?|b2b\s+buyers?|b2c\s+customers?|startups?|travelers?|shoppers?|fitness\s+enthusiasts?|elderly\s+users?|kids?|teams?|agencies))\b/gi,
    labelFormatter: (m) => titleCase(m[1].trim()),
    detailFormatter: () => `Audience explicitly named in the request.`,
  },
  // Mobile / platform / tech stack
  {
    slotKey: 'platforms_or_tech',
    category: 'technical',
    titlePrefix: 'Platform / Tech Specified',
    pattern:
      /\b(wordpress|webflow|shopify|wix|squarespace|react|next\.?js|vue|angular|flutter|react\s*native|swift|kotlin|ios(?:\s+and\s+android)?|android(?:\s+and\s+ios)?|firebase|supabase|fastapi|node\.?js|vercel|netlify|aws|domain\s+already\s+purchased|hosted\s+on\s+\w+)\b/gi,
    labelFormatter: (m) => titleCase(m[1].trim()),
    detailFormatter: (m) => `Explicit platform or technology mentioned: ${m[1].trim()}.`,
  },
  // Design deliverable format (for Design domain)
  {
    slotKey: 'design_deliverable_format',
    category: 'deliverable',
    titlePrefix: 'Design Format',
    pattern: /\b(in\s+figma|figma\s+file|figma\s+prototype|sketch\s+file|adobe\s+xd|canva|html\/css\s+handoff|dev\s+handoff)\b/gi,
    labelFormatter: (m) => titleCase(m[1].trim()),
    detailFormatter: () => `Design deliverable format referenced in request.`,
  },
];

function titleCase(str: string): string {
  return str
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function truncate(str: string, max: number): string {
  return str.length <= max ? str : `${str.slice(0, max - 1).trim()}…`;
}

function normalizeKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function inferProjectTitle(rawText: string, domain: ProjectDomain): string {
  const cleaned = rawText.replace(/\s+/g, ' ').trim();
  const patterns: RegExp[] = [
    /(?:build|create|design|make|need|want|looking for)\s+(?:a|an)?\s*([^.,!?\n]{4,48}?)(?:\s+(?:quickly|asap|soon|by|for|with|that|where|—|-)|[.!?]|$)/i,
  ];
  for (const re of patterns) {
    const m = re.exec(cleaned);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (candidate.length >= 4) {
        return truncate(titleCase(candidate), 46);
      }
    }
  }
  const fallback: Record<ProjectDomain, string> = {
    website: 'Website Project Brief',
    webapp: 'Web App Project Brief',
    mobile: 'Mobile App Project Brief',
    design: 'UI/UX Design Project Brief',
    general: 'Project Request Brief',
  };
  return fallback[domain];
}

function hasExplicitPlatform(text: string): boolean {
  return /\b(ios|android|cross[-\s]?platform|flutter|react\s*native)\b/i.test(text);
}

/**
 * Deterministic 3-stage pipeline (browser-ready, offline-safe, zero hallucinations):
 *  - Stage 1: Rule/pattern extraction + 70+ vague-term lexicon scan
 *  - Stage 2: Domain decision-slot coverage check (missing decisions)
 *  - Stage 3: Substring Grounding Gate ("No Receipt = Not Confirmed")
 */
export function analyzeProjectRequest(
  rawText: string,
  domain: ProjectDomain
): BriefAnalysis {
  idCounter = 0;
  const text = rawText.trim();
  const rawItems: ReviewItem[] = [];
  const seenConfirmed = new Set<string>();
  const matchedSlots = new Set<string>();

  // --- Stage 1A: Extract explicit confirmed facts ---
  for (const rule of EXTRACTION_RULES) {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      const matchedPhrase = match[0].trim();
      if (!matchedPhrase) continue;

      const label = rule.labelFormatter ? rule.labelFormatter(match) : matchedPhrase;
      const dedupeKey = `${rule.category}:${normalizeKey(matchedPhrase)}`;
      if (seenConfirmed.has(dedupeKey)) continue;
      seenConfirmed.add(dedupeKey);

      if (rule.slotKey) {
        // Avoid marking `timeline` confirmed solely by "next week" (handled as unclear in lexicon)
        if (rule.slotKey === 'timeline' && /\b(next|this)\s+(week|month)\b/i.test(matchedPhrase)) {
          continue;
        }
        matchedSlots.add(rule.slotKey);
      }

      if (rule.slotKey === 'platforms_or_tech' && hasExplicitPlatform(matchedPhrase)) {
        matchedSlots.add('app_platforms');
        // Emit dedicated `app_platforms` item so mobile Draft Brief field shows Confirmed instead of TBC
        if (domain === 'mobile' && !seenConfirmed.has(`app_platforms:${normalizeKey(matchedPhrase)}`)) {
          seenConfirmed.add(`app_platforms:${normalizeKey(matchedPhrase)}`);
          rawItems.push({
            id: makeId('cfm'),
            category: 'technical',
            status: 'confirmed',
            title: `Mobile OS: ${titleCase(matchedPhrase)}`,
            detail: `Target mobile platform explicitly mentioned: “${matchedPhrase}”.`,
            quote: {
              text: matchedPhrase,
              start: match.index,
              end: match.index + matchedPhrase.length,
            },
            slotKey: 'app_platforms',
          });
        }
      }

      // Skip overly generic "for business" hits — those are caught as unclear wording
      if (rule.category === 'audience' && /\bour business\b/i.test(matchedPhrase)) {
        continue;
      }

      // Skip deliverables the client says they are ALREADY providing (e.g., "we will provide the logo")
      if (rule.category === 'deliverable' && /^logo$/i.test(matchedPhrase)) {
        const before = text.slice(Math.max(0, match.index - 28), match.index);
        if (/\b(?:provide|share|send|supply|have|existing|our|own)\s+(?:the\s+|our\s+|my\s+)?$/i.test(before)) {
          continue;
        }
      }

      // Skip tentative/deferred features (e.g., "Maybe add online payments later if possible")
      if (rule.category === 'feature') {
        const beforeClause = text.slice(Math.max(0, match.index - 24), match.index);
        const afterClause = text.slice(match.index + match[0].length, match.index + match[0].length + 24);
        if (
          /\b(?:maybe|possibly|perhaps|might(?:\s+add|\s+want)?)\b/i.test(beforeClause) ||
          /\b(?:later|if\s+possible|nice\s+to\s+have)\b/i.test(afterClause)
        ) {
          continue;
        }
      }

      rawItems.push({
        id: makeId('cfm'),
        category: rule.category,
        status: 'confirmed',
        title: label,
        detail: rule.detailFormatter ? rule.detailFormatter(match) : rule.titlePrefix,
        quote: {
          text: matchedPhrase,
          start: match.index,
          end: match.index + match[0].length,
        },
        slotKey: rule.slotKey,
      });
    }
  }

  // Also check explicit "pages: Home, About, Contact" or list patterns
  const listPagesMatch = /\b(home|about|menu|contact|pricing|services|faq|portfolio|shop|products|checkout|cart|blog)\b/gi;
  const pageNames = new Set<string>();
  let pm: RegExpExecArray | null;
  while ((pm = listPagesMatch.exec(text)) !== null) {
    pageNames.add(titleCase(pm[1]));
  }
  if (pageNames.size >= 2 && !matchedSlots.has('pages_or_screens')) {
    const firstWord = Array.from(pageNames)[0];
    const span = findExactQuoteSpan(text, firstWord);
    if (span) {
      matchedSlots.add('pages_or_screens');
      rawItems.push({
        id: makeId('cfm'),
        category: 'deliverable',
        status: 'confirmed',
        title: `Named Pages: ${Array.from(pageNames).join(', ')}`,
        detail: 'Specific page names extracted from the request.',
        quote: span,
        slotKey: 'pages_or_screens',
      });
    }
  }

  // Check if business type / context is explicitly stated (e.g., "for our bakery")
  const bizContext = /\bfor\s+(?:our|my)\s+([a-z][a-z\s-]{2,24}?)\b(?=\s+(?:by|with|that|where|and|to|in|on|using|keep|—|-)|[.!?,]|$)/i.exec(text);
  if (
    bizContext &&
    bizContext[1] &&
    !/^(business|company|startup|brand|team|store|shop|project|website|app|site|fresh|modern|new|simple|clean|basic|small|quick|launch|users?)$/i.test(bizContext[1].trim())
  ) {
    const full = bizContext[0].trim();
    const span = findExactQuoteSpan(text, full, bizContext.index);
    if (span && !seenConfirmed.has(`context:${normalizeKey(full)}`)) {
      seenConfirmed.add(`context:${normalizeKey(full)}`);
      rawItems.push({
        id: makeId('cfm'),
        category: 'audience',
        status: 'confirmed',
        title: `Business Context: ${titleCase(bizContext[1].trim())}`,
        detail: 'Business or industry context explicitly stated in the request.',
        quote: span,
      });
    }
  }

  // Check for explicit definition of done keywords
  const doneMatch = /\b(definition of done|acceptance criteria|done when|ready when|must pass|approved by [^.!?\n,]+)\b/i.exec(text);
  if (doneMatch) {
    const span = findExactQuoteSpan(text, doneMatch[0], doneMatch.index);
    if (span) {
      matchedSlots.add('definition_of_done');
      rawItems.push({
        id: makeId('cfm'),
        category: 'done_criteria',
        status: 'confirmed',
        title: `Approval / Done Criteria`,
        detail: `Stated completion indicator: “${doneMatch[0].trim()}”.`,
        quote: span,
        slotKey: 'definition_of_done',
      });
    }
  }

  // Check for explicit maintenance/handoff mentions
  const maintMatch = /\b(maintenance|ongoing support|we will manage updates|handoff guide|monthly retainer)\b/i.exec(text);
  if (maintMatch) {
    const span = findExactQuoteSpan(text, maintMatch[0], maintMatch.index);
    if (span) {
      matchedSlots.add('maintenance_handoff');
      rawItems.push({
        id: makeId('cfm'),
        category: 'responsibility',
        status: 'confirmed',
        title: `Post-Launch / Handoff Note`,
        detail: `Mentioned in request: “${maintMatch[0].trim()}”.`,
        quote: span,
        slotKey: 'maintenance_handoff',
      });
    }
  }

  // Check for explicit design references (URLs or "brand guide")
  const refMatch = /(https?:\/\/\S+|\bbrand\s+(?:guide(?:lines)?|colors?|book)\b|\bexisting\s+(?:logo|colors?|brand(?:ing)?(?:\s+colors?)?)\b)/i.exec(text);
  if (refMatch) {
    const span = findExactQuoteSpan(text, refMatch[0], refMatch.index);
    if (span) {
      matchedSlots.add('design_references');
      rawItems.push({
        id: makeId('cfm'),
        category: 'design',
        status: 'confirmed',
        title: `Design Reference / Asset`,
        detail: `Referenced brand guideline or link: “${refMatch[0].trim()}”.`,
        quote: span,
        slotKey: 'design_references',
      });
    }
  }

  // --- Stage 1B: Flag vague / ambiguous terms (Unclear) ---
  const seenUnclearSpans = new Set<string>();
  const unclearSlotHints = new Map<string, ReviewItem>();

  for (const entry of VAGUE_TERMS) {
    const re = new RegExp(entry.pattern.source, entry.pattern.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const matched = m[0].trim();
      if (!matched) continue;
      const spanKey = `${m.index}-${m.index + m[0].length}`;
      if (seenUnclearSpans.has(spanKey)) continue;

      // Avoid double-flagging "modern website" vs "modern" when overlapping heavily
      let overlaps = false;
      for (const existing of seenUnclearSpans) {
        const [es, ee] = existing.split('-').map(Number);
        if (m.index >= es && m.index + m[0].length <= ee) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;
      seenUnclearSpans.add(spanKey);

      const quote: QuoteSpan = {
        text: matched,
        start: m.index,
        end: m.index + m[0].length,
      };

      const item: ReviewItem = {
        id: makeId('unc'),
        category: entry.category,
        status: 'unclear',
        title: `Unclear term: “${matched}”`,
        detail: `Quoted wording needs a concrete definition before scoping or building.`,
        quote,
        reason: entry.whyAmbiguous,
        clarificationHint: entry.question,
      };
      rawItems.push(item);

      // Remember unclear hits by category so brief fields show "Unclear" when relevant
      if (!unclearSlotHints.has(entry.category)) {
        unclearSlotHints.set(entry.category, item);
      }
    }
  }

  // --- Stage 2: Check domain-specific missing decisions ---
  const domainSlots = getSlotsForDomain(domain);
  const missingItems: ReviewItem[] = [];

  for (const slot of domainSlots) {
    if (matchedSlots.has(slot.slotKey)) continue;
    missingItems.push({
      id: makeId('mis'),
      category: slot.category,
      status: 'missing',
      title: `Missing: ${slot.label}`,
      detail: 'Not stated in the original request. Marked as “To be confirmed” in the draft brief.',
      reason: slot.whyItMatters,
      clarificationHint: slot.question,
      slotKey: slot.slotKey,
    });
  }

  // --- Stage 3: Substring Grounding Gate ("No Receipt = Not Confirmed") ---
  const { verified, rejectedCount } = enforceGroundingGate(text, [
    ...rawItems,
    ...missingItems,
  ]);

  // --- Build Structured Editable Draft Brief Fields (zero silent inventions) ---
  const briefFields: BriefField[] = domainSlots.map((slot) => {
    const confirmedMatches = verified.filter(
      (it) => it.status === 'confirmed' && it.slotKey === slot.slotKey
    );
    if (confirmedMatches.length > 0) {
      return {
        id: makeId('fld'),
        slotKey: slot.slotKey,
        label: slot.label,
        value: confirmedMatches.map((it) => it.title).join('; '),
        status: 'confirmed',
        quote: confirmedMatches[0].quote,
      };
    }

    const unclearMatch =
      unclearSlotHints.get(slot.category) ??
      verified.find((it) => it.status === 'unclear' && it.category === slot.category);

    if (unclearMatch && unclearMatch.quote) {
      return {
        id: makeId('fld'),
        slotKey: slot.slotKey,
        label: slot.label,
        value: `${TBC} — client wrote “${unclearMatch.quote.text}”`,
        status: 'unclear',
        quote: unclearMatch.quote,
      };
    }

    return {
      id: makeId('fld'),
      slotKey: slot.slotKey,
      label: slot.label,
      value: TBC,
      status: 'missing',
    };
  });

  // --- Build Editable Deliverables Checklist ---
  const checklist: ChecklistItem[] = [];
  const addedChecklistKeys = new Set<string>();

  for (const item of verified) {
    if (
      item.status === 'confirmed' &&
      (item.category === 'deliverable' ||
        item.category === 'feature' ||
        item.category === 'content')
    ) {
      const key = normalizeKey(item.title);
      if (addedChecklistKeys.has(key)) continue;
      addedChecklistKeys.add(key);
      checklist.push({
        id: makeId('chk'),
        label: item.title,
        status: 'confirmed',
        checked: false,
        quote: item.quote,
      });
    }
  }

  // Always include key unresolved decisions as "To be confirmed" checklist rows
  const tbcSlots: Array<{ slotKey: string; label: string }> = [
    { slotKey: 'pages_or_screens', label: 'Confirm exact pages / screens list (To be confirmed)' },
    { slotKey: 'core_features', label: 'Lock down v1 core feature scope (To be confirmed)' },
    { slotKey: 'content_ownership', label: 'Receive final copy, logo & media assets (To be confirmed)' },
    { slotKey: 'timeline', label: 'Confirm exact launch deadline & milestones (To be confirmed)' },
    { slotKey: 'definition_of_done', label: 'Agree on acceptance criteria & sign-off owner (To be confirmed)' },
  ];

  for (const row of tbcSlots) {
    if (!matchedSlots.has(row.slotKey)) {
      checklist.push({
        id: makeId('chk'),
        label: row.label,
        status: 'tbc',
        checked: false,
      });
    }
  }

  // --- Build Prioritized P0 / P1 / P2 Client Questions (deduped) ---
  const questions: ClientQuestion[] = [];
  const seenQuestionKeys = new Set<string>();

  const pushQuestion = (
    priority: QuestionPriority,
    topic: string,
    question: string,
    whyItMatters: string,
    linkedItemId?: string,
    sourceQuote?: string
  ) => {
    const key = normalizeKey(topic).slice(0, 28) + ':' + normalizeKey(question).slice(0, 32);
    if (seenQuestionKeys.has(key)) return;
    seenQuestionKeys.add(key);
    questions.push({
      id: makeId('q'),
      priority,
      topic,
      question,
      whyItMatters,
      include: true,
      linkedItemId,
      sourceQuote,
    });
  };

  // 1. P0 blockers from missing critical decisions
  for (const slot of domainSlots.filter((s) => s.priority === 'P0')) {
    if (matchedSlots.has(slot.slotKey)) continue;
    const linkedMissing = verified.find(
      (it) => it.status === 'missing' && it.slotKey === slot.slotKey
    );
    const matchingUnclear = verified.find(
      (it) => it.status === 'unclear' && it.category === slot.category
    );
    const qText =
      matchingUnclear && matchingUnclear.quote
        ? `${slot.question} (You mentioned “${matchingUnclear.quote.text}”.)`
        : slot.question;
    pushQuestion(
      'P0',
      slot.label,
      qText,
      slot.whyItMatters,
      linkedMissing?.id ?? matchingUnclear?.id,
      matchingUnclear?.quote?.text
    );
  }

  // 2. P0/P1 questions from high-risk vague wording not already covered
  for (const item of verified.filter((it) => it.status === 'unclear')) {
    if (!item.clarificationHint || !item.quote) continue;
    const matchedEntry = VAGUE_TERMS.find(
      (v) => v.whyAmbiguous === item.reason
    );
    const priority = matchedEntry?.priority ?? 'P1';
    const alreadyCoveredBySlot = questions.some(
      (q) => q.sourceQuote && q.sourceQuote.toLowerCase() === item.quote!.text.toLowerCase()
    );
    if (alreadyCoveredBySlot) continue;
    pushQuestion(
      priority,
      `Clarify “${item.quote.text}”`,
      item.clarificationHint,
      item.reason ?? 'Vague wording creates conflicting expectations.',
      item.id,
      item.quote.text
    );
  }

  // 3. Remaining P1 & P2 missing decision slots
  for (const slot of domainSlots.filter((s) => s.priority !== 'P0')) {
    if (matchedSlots.has(slot.slotKey)) continue;
    const linkedMissing = verified.find(
      (it) => it.status === 'missing' && it.slotKey === slot.slotKey
    );
    pushQuestion(
      slot.priority,
      slot.label,
      slot.question,
      slot.whyItMatters,
      linkedMissing?.id
    );
  }

  // Sort strictly P0 -> P1 -> P2
  const priorityOrder: Record<QuestionPriority, number> = { P0: 0, P1: 1, P2: 2 };
  questions.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  // --- Compute Clarity Score (0–100) ---
  const clarity = computeClarityScore(domain, verified, matchedSlots, rejectedCount);

  const projectTitle = inferProjectTitle(text, domain);
  const confirmedDeliverables = verified.filter(
    (it) => it.status === 'confirmed' && it.category === 'deliverable'
  );
  const summaryLine =
    confirmedDeliverables.length > 0
      ? `Draft brief grounded in ${clarity.confirmedCount} confirmed quote(s) — ${clarity.unclearCount} unclear phrase(s) flagged and ${clarity.missingCount} decision(s) left as “To be confirmed”.`
      : `Very sparse request — ${clarity.unclearCount} unclear phrase(s) flagged and ${clarity.missingCount} critical decision(s) locked as “To be confirmed” until the client replies.`;

  const baselineFields = briefFields.map((f) => ({
    slotKey: f.slotKey,
    label: f.label,
    value: f.value,
    status: f.status,
    quoteText: f.quote?.text,
  }));

  return {
    id: makeId('analysis'),
    analyzedAt: new Date().toISOString(),
    domain,
    rawRequest: text,
    projectTitle,
    summaryLine,
    items: verified,
    briefFields,
    checklist,
    questions,
    clarity,
    engineLabel: 'Deterministic Lexicon + Substring Grounding Gate (Offline-Ready)',
    baselineFields,
    baselineScore: clarity.score,
    rounds: [],
    changeLog: [],
    engineMeta: { mode: 'offline-deterministic' },
    lockedSnapshot: null,
  };
}

export function computeClarityScore(
  domain: ProjectDomain,
  items: ReviewItem[],
  matchedSlots?: Set<string>,
  rejectedUnverifiedCount = 0
): ClarityBreakdown {
  const slots = getSlotsForDomain(domain);
  const confirmedItems = items.filter((it) => it.status === 'confirmed');
  const unclearItems = items.filter((it) => it.status === 'unclear');
  const missingItems = items.filter((it) => it.status === 'missing');

  const resolvedSlots =
    matchedSlots ??
    new Set(confirmedItems.map((it) => it.slotKey).filter((k): k is string => Boolean(k)));

  const totalWeight = slots.reduce((sum, s) => sum + s.weight, 0) || 1;
  const coveredWeight = slots
    .filter((s) => resolvedSlots.has(s.slotKey))
    .reduce((sum, s) => sum + s.weight, 0);

  const slotCoveragePct = Math.round((coveredWeight / totalWeight) * 100);
  const penalty = Math.min(35, unclearItems.length * 4);
  const rawScore = Math.max(8, Math.min(100, Math.round(slotCoveragePct - penalty * 0.45)));

  const riskLabel: ClarityBreakdown['riskLabel'] =
    rawScore >= 70 ? 'Mostly Clear' : rawScore >= 40 ? 'Needs Clarification' : 'High Risk';

  const explanation =
    riskLabel === 'High Risk'
      ? 'Too many critical decisions are missing or vague. Send the P0 questions before quoting or starting work.'
      : riskLabel === 'Needs Clarification'
        ? 'Some requirements are confirmed, but key gaps remain. Confirm “To be confirmed” items before kickoff.'
        : 'Most core decisions are grounded in quotes. Review remaining P1/P2 details to finalize scope.';

  return {
    score: rawScore,
    riskLabel,
    confirmedCount: confirmedItems.length,
    unclearCount: unclearItems.length,
    missingCount: missingItems.length,
    rejectedUnverifiedCount,
    slotCoveragePct,
    explanation,
  };
}
