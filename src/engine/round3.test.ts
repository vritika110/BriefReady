import assert from 'node:assert/strict';
import { analyzeProjectRequest } from './analyzer.ts';
import { applyClientReply } from './rebrief.ts';
import { restorePiiTokens, scrubPii } from './piiScrubber.ts';
import { buildHighlightedSegments } from './grounding.ts';
import {
  computeFieldDiffs,
  createScopeSnapshot,
  decodeSnapshotFromHash,
  encodeSnapshotToHash,
  parseSnapshotJson,
  verifySnapshotIntegrity,
} from './snapshot.ts';

// ---------------------------------------------------------------------------
// 1. Iterative Client-Reply Re-Briefing Loop
// ---------------------------------------------------------------------------
const initial = analyzeProjectRequest(
  'Hi! Build a modern website quickly for our business — keep it simple and user-friendly.',
  'website'
);
const initialScore = initial.clarity.score;
assert.ok(initialScore < 40, 'Starter vague brief should score High Risk');

const followUp =
  'Hi! We need 5 pages: Home, About, Services, Testimonials, and Contact with an inquiry form. Launch by 25 February 2027. Our budget is around ₹40,000 fixed. We will provide the logo and text copy. Target audience is local small businesses. We like https://linear.app as reference. Done when approved by Rohan Mehta with 2 revision rounds. We will handle updates ourselves after handoff.';

const r1 = applyClientReply(initial, followUp, 'whatsapp');
assert.equal(r1.duplicate, false, 'First reply must not be treated as duplicate');
assert.equal(r1.error, undefined, 'Valid reply must not return error');
assert.ok(r1.round, 'Round record must be created');
assert.ok(
  r1.round!.scoreDelta > 30,
  `Expected large positive Clarity Score delta, got ${r1.round!.scoreDelta}`
);
assert.ok(
  r1.analysis.clarity.score > initialScore,
  'After score must exceed Before score'
);
assert.ok(
  r1.round!.matchedSlots.length >= 6,
  `Expected at least 6 promoted slots, got ${r1.round!.matchedSlots.length}`
);

// Every promoted slot MUST have a verbatim quote inside the followUp reply
for (const slot of r1.round!.matchedSlots) {
  assert.ok(
    followUp.toLowerCase().includes(slot.quote.text.toLowerCase()),
    `Promoted slot "${slot.slotKey}" quote "${slot.quote.text}" must exist verbatim inside followUp`
  );
  assert.equal(slot.quote.sourceRound, 1, 'Quote must record sourceRound = 1');
}

// Vague "quickly" and "modern" should be resolved by concrete date + reference URL
assert.ok(
  r1.round!.resolvedUnclearQuotes.some((q) => /quickly/i.test(q)),
  'Concrete launch date should resolve "quickly"'
);
assert.ok(
  r1.round!.resolvedUnclearQuotes.some((q) => /modern/i.test(q)),
  'Reference URL should resolve "modern"'
);

// Change log must record audit events
assert.ok((r1.analysis.changeLog ?? []).length >= 7, 'Auditable change log must record events');
assert.ok(
  r1.analysis.questions.some((q) => q.answeredInRound === 1 && !q.include),
  'Answered questions must be auto-unchecked after reply'
);

// Regression (E2E bug fix #1): Original Request highlights must NEVER include Round 1 reply offsets
const postRebriefSegs = buildHighlightedSegments(r1.analysis.rawRequest, r1.analysis.items);
assert.equal(
  postRebriefSegs.map((s) => s.text).join(''),
  r1.analysis.rawRequest,
  'Rejoined highlights after re-brief must equal rawRequest'
);
for (const seg of postRebriefSegs) {
  if (seg.status !== 'plain') {
    for (const id of seg.itemIds) {
      const it = r1.analysis.items.find((x) => x.id === id);
      assert.ok(
        !it?.quote?.sourceRound || it.quote.sourceRound === 0,
        `Segment "${seg.text}" must not reference Round >= 1 reply item "${it?.title}"`
      );
    }
  }
}

// Regression (E2E bug fix #2): pages_or_screens must NOT duplicate overlapping sub-clauses
const pagesField = r1.analysis.briefFields.find((f) => f.slotKey === 'pages_or_screens');
assert.ok(pagesField, 'pages_or_screens field must exist');
assert.ok(
  !pagesField!.value.includes('; pages:'),
  `pages_or_screens must not repeat sub-clause, got: ${pagesField!.value}`
);

// Idempotency: pasting the exact same reply twice must skip cleanly
const dup = applyClientReply(r1.analysis, followUp, 'whatsapp');
assert.equal(dup.duplicate, true, 'Duplicate reply must be detected');
assert.equal(dup.round, null, 'Duplicate reply must not create a new round');
assert.equal(
  (dup.analysis.rounds ?? []).length,
  1,
  'Round count must remain 1 after duplicate reply'
);

// Bad / tiny replies rejected gracefully
const emptyReply = applyClientReply(initial, '   ', 'email');
assert.ok(emptyReply.error, 'Whitespace reply must return validation error');

// ---------------------------------------------------------------------------
// 2. Client-Side PII Scrubber (Reversible Tokens)
// ---------------------------------------------------------------------------
const piiInput =
  'Hi Priya, I am Rohan Mehta from SweetCrumb Bakery. Email me at rohan@sweetcrumb.in or call +91 98765 43210. Also cc rohan@sweetcrumb.in and see https://sweetcrumb.in/menu. Budget is ₹25,000 by 2027-01-15. Need 4 pages in Figma.';

const scrubbed = scrubPii(piiInput, { customTerms: ['SweetCrumb'] });
assert.ok(!scrubbed.redactedText.includes('rohan@sweetcrumb.in'), 'Email must be redacted');
assert.ok(!scrubbed.redactedText.includes('98765'), 'Phone must be redacted');
assert.ok(!scrubbed.redactedText.includes('https://sweetcrumb.in/menu'), 'URL must be redacted');
assert.ok(!scrubbed.redactedText.includes('Rohan Mehta'), 'Person name must be redacted');
assert.ok(!scrubbed.redactedText.includes('SweetCrumb'), 'Custom term must be redacted');
assert.ok(scrubbed.redactedText.includes('₹25,000'), 'Currency must NOT be masked as phone');
assert.ok(scrubbed.redactedText.includes('2027-01-15'), 'ISO date must NOT be masked as phone');
assert.ok(scrubbed.redactedText.includes('Figma'), 'Tool name must NOT be masked as person name');

// Duplicate email must reuse [EMAIL_1]
const emailMatches = scrubbed.redactedText.match(/\[EMAIL_1\]/g) ?? [];
assert.equal(emailMatches.length, 2, 'Repeated email must reuse the same token [EMAIL_1]');

// Round-trip restoration must be 100% lossless
const restored = restorePiiTokens(scrubbed.redactedText, scrubbed.tokenMap);
assert.equal(restored, piiInput, 'Restored text must exactly equal original input');

// Empty string safety
assert.equal(scrubPii('').totalReplacements, 0, 'Empty input should produce 0 replacements');

// ---------------------------------------------------------------------------
// 3. Scope Sign-Off Snapshot, Diff View & URL Hash Round-Trip
// ---------------------------------------------------------------------------
const diffs = computeFieldDiffs(r1.analysis);
assert.ok(
  diffs.filter((d) => d.changeType === 'promoted').length >= 6,
  'Diff view must mark newly resolved reply slots as promoted'
);

const snapshot = await createScopeSnapshot(r1.analysis, {
  signedByBuilder: 'Team Coderz',
  signedByClient: 'Rohan Mehta',
  signOffNote: 'Approved for v1 kickoff',
  redactPii: true,
});
assert.equal(snapshot.schemaVersion, '1.0');
assert.ok(snapshot.contentHash.length >= 16, 'Snapshot must carry content hash');
assert.ok(
  !snapshot.rawRequest.includes('rohan@sweetcrumb.in'),
  'Redacted snapshot must not leak emails'
);

// Encode & decode URL hash (with UTF-8 ₹ symbol!)
const { hash, tooLarge } = encodeSnapshotToHash(snapshot);
assert.equal(tooLarge, false, 'Normal snapshot should fit cleanly in URL hash');
const decoded = decodeSnapshotFromHash(hash);
assert.ok(decoded.snapshot, 'Encoded hash must decode back cleanly');
assert.equal(decoded.snapshot!.snapshotId, snapshot.snapshotId);
assert.equal(decoded.snapshot!.finalScore, snapshot.finalScore);
assert.ok(
  decoded.snapshot!.diffs.some((d) => d.currentValue.includes('₹40,000')),
  'UTF-8 ₹ symbol must survive URL hash round-trip'
);

// Corrupt / invalid hash & JSON handling
assert.ok(decodeSnapshotFromHash('#snapshot=!!!NOTBASE64!!!').error, 'Corrupt hash must error cleanly');
assert.ok(decodeSnapshotFromHash('#snapshot=').error, 'Empty hash must error cleanly');
assert.ok(parseSnapshotJson('{bad json').error, 'Malformed JSON must error cleanly');
assert.ok(parseSnapshotJson('{"schemaVersion":"9.9"}').error, 'Wrong schema version must error cleanly');
assert.equal(parseSnapshotJson(JSON.stringify(snapshot)).snapshot?.snapshotId, snapshot.snapshotId);

// Tamper-evident SHA-256 integrity verification
const okCheck = await verifySnapshotIntegrity(snapshot);
assert.equal(okCheck.verified, true, 'Unmodified snapshot must pass SHA-256 integrity check');
const tampered = { ...snapshot, finalScore: 100 };
const badCheck = await verifySnapshotIntegrity(tampered);
assert.equal(badCheck.verified, false, 'Tampered snapshot must fail SHA-256 integrity check');

// ---------------------------------------------------------------------------
// 4. Robustness on hostile / weird inputs
// ---------------------------------------------------------------------------
const xss = analyzeProjectRequest('<script>alert("xss")</script> need a modern site', 'website');
assert.ok(xss.items.length > 0, 'XSS payload must not crash analyzer');

const empty = analyzeProjectRequest('', 'general');
assert.equal(empty.clarity.confirmedCount, 0, 'Empty input must produce 0 confirmed items');

console.log('PASS: All BriefReady Round 3 engine tests passed.');
console.log(
  `Re-brief delta: ${initialScore} -> ${r1.analysis.clarity.score} (+${r1.round!.scoreDelta}) | ` +
    `Promoted: ${r1.round!.matchedSlots.length} slots | PII entities: ${scrubbed.entities.length} | ` +
    `Snapshot hash: ${snapshot.contentHash.slice(0, 12)}...`
);
