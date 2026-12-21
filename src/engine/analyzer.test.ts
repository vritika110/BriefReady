import assert from 'node:assert/strict';
import { analyzeProjectRequest } from './analyzer.ts';
import { buildHighlightedSegments, enforceGroundingGate } from './grounding.ts';
import { formatClientQuestionsMessage, formatDraftBriefMarkdown } from './exporter.ts';

// 1. Classic vague prompt test
const classic = analyzeProjectRequest(
  'Hi! Build a modern website quickly for our business — keep it simple and user-friendly.',
  'website'
);

assert.equal(classic.clarity.riskLabel, 'High Risk', 'Classic vague request must be High Risk');
assert.ok(classic.clarity.score < 40, `Expected score < 40, got ${classic.clarity.score}`);

const unclearTexts = classic.items
  .filter((it) => it.status === 'unclear')
  .map((it) => it.quote?.text.toLowerCase() ?? '');
for (const expected of ['modern', 'quickly', 'simple', 'user-friendly']) {
  assert.ok(
    unclearTexts.some((q) => q.includes(expected)),
    `Expected vague term "${expected}" to be flagged, got: ${unclearTexts.join(', ')}`
  );
}

// Verify zero unbacked confirmed items
for (const item of classic.items.filter((it) => it.status === 'confirmed')) {
  assert.ok(item.quote?.text, `Confirmed item "${item.title}" must carry a quote`);
  assert.ok(
    classic.rawRequest.includes(item.quote!.text),
    `Quote "${item.quote!.text}" must exist verbatim inside rawRequest`
  );
}

// Ensure missing slots are locked as "To be confirmed"
const timelineField = classic.briefFields.find((f) => f.slotKey === 'timeline');
assert.ok(timelineField?.value.startsWith('To be confirmed'), 'Timeline field must be To be confirmed');

// 2. Partial detailed request test
const bakery = analyzeProjectRequest(
  'Hey team, we need a clean, mobile-friendly website for our bakery by 15 January 2027. Must have 4 pages: Home, Menu, About, and Contact with an inquiry form. We will provide the logo and food photos, and our budget is around ₹25,000.',
  'website'
);

assert.ok(
  bakery.clarity.score > classic.clarity.score,
  `Bakery score (${bakery.clarity.score}) should exceed classic vague score (${classic.clarity.score})`
);
assert.ok(
  bakery.items.some((it) => it.status === 'confirmed' && it.slotKey === 'pages_or_screens'),
  'Should extract explicit 4 pages'
);
assert.ok(
  bakery.items.some((it) => it.status === 'confirmed' && it.slotKey === 'timeline'),
  'Should extract 15 January 2027'
);
assert.ok(
  bakery.items.some((it) => it.status === 'confirmed' && it.slotKey === 'budget'),
  'Should extract ₹25,000 budget'
);
assert.ok(
  bakery.items.some((it) => it.status === 'confirmed' && it.slotKey === 'content_ownership'),
  'Should extract content ownership'
);

// 3. Substring grounding gate test (blocks hallucinated claims)
const gateResult = enforceGroundingGate('Build a simple landing page.', [
  {
    id: 'fake-1',
    category: 'budget',
    status: 'confirmed',
    title: 'Budget: $50,000',
    detail: 'Hallucinated claim',
    quote: { text: '$50,000 budget', start: 0, end: 14 },
  },
]);
assert.equal(gateResult.rejectedCount, 1, 'Grounding gate must reject unverified quote');
assert.equal(gateResult.verified[0].status, 'missing', 'Rejected item must downgrade to missing');
assert.ok(gateResult.verified[0].groundingNote, 'Rejected item must carry groundingNote');

// 4. Highlight segments preserve exact raw text with zero dropped chars
const segments = buildHighlightedSegments(classic.rawRequest, classic.items);
assert.equal(
  segments.map((s) => s.text).join(''),
  classic.rawRequest,
  'Rejoined highlight segments must exactly equal rawRequest'
);

// 5. Export formatting sanity checks
const md = formatDraftBriefMarkdown(bakery);
assert.ok(md.includes('## Original Client Request'), 'Markdown must quote original request');
assert.ok(md.includes('## Deliverables Checklist'), 'Markdown must include checklist');

const wa = formatClientQuestionsMessage(classic.questions, classic.projectTitle, 'whatsapp');
assert.ok(wa.includes('[P0]'), 'WhatsApp message must include P0 questions');

// 6. Regression checks for precision across remaining samples
const tutor = analyzeProjectRequest(
  'Can you build a simple web app ASAP where students can find tutors, book a slot, and get reminders? We need login, admin panel, and analytics. Keep it scalable and affordable — similar to Calendly with some AI-powered recommendations. We will figure out the branding later.',
  'webapp'
);
assert.ok(
  !tutor.items.some((it) => it.category === 'budget' && it.status === 'confirmed'),
  'Word "tutors," must never trigger a false budget extraction'
);

const fitness = analyzeProjectRequest(
  'Looking for a fresh, eye-catching redesign of our fitness landing page and onboarding screens in Figma. Needs to feel modern and intuitive for Gen-Z users. Our marketing lead will share final copy next week. Target handoff is 28 December 2026.',
  'design'
);
assert.ok(
  !fitness.items.some((it) => it.title === 'Business Context: Fresh'),
  'Adjective "fresh" must not be extracted as business context'
);
assert.ok(
  !bakery.items.some((it) => it.status === 'confirmed' && /online payments/i.test(it.title)),
  'Tentative "Maybe add online payments later if possible" must not be marked Confirmed'
);
assert.ok(
  !bakery.items.some((it) => it.status === 'confirmed' && it.title === 'Logo'),
  'Client-supplied logo must not be listed as a requested deliverable'
);

console.log('PASS: All BriefReady engine & grounding gate tests passed.');
console.log(
  `Classic score: ${classic.clarity.score}/100 (${classic.clarity.confirmedCount}C/${classic.clarity.unclearCount}U/${classic.clarity.missingCount}M) | Bakery score: ${bakery.clarity.score}/100 (${bakery.clarity.confirmedCount}C/${bakery.clarity.unclearCount}U/${bakery.clarity.missingCount}M)`
);
