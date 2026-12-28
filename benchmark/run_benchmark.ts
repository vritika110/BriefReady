import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeProjectRequest } from '../src/engine/analyzer.ts';
import { enforceGroundingGate } from '../src/engine/grounding.ts';
import { scrubPii } from '../src/engine/piiScrubber.ts';
import type { ProjectDomain } from '../src/types/brief.ts';

interface BenchmarkCase {
  id: string;
  domain: ProjectDomain;
  channel: string;
  text: string;
  expectedVagueTerms: string[];
  expectedSlots: string[];
  forbiddenSlots: string[];
  isPromptInjection?: boolean;
  containsPii?: boolean;
  simulatedHallucination?: { slotKey: string; title: string; quote: string };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const cases: BenchmarkCase[] = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf-8')
);

let vagueExpectedTotal = 0;
let vagueHitTotal = 0;
let slotExpectedTotal = 0;
let slotHitTotal = 0;
let forbiddenViolations = 0;
let hallucinationsInjected = 0;
let hallucinationsRejected = 0;
let unbackedConfirmedTotal = 0;
let confirmedTotal = 0;
let piiCasesTotal = 0;
let piiCasesMasked = 0;

const rows = cases.map((c) => {
  const result = analyzeProjectRequest(c.text, c.domain);

  // Vague term recall
  const unclearQuotes = result.items
    .filter((i) => i.status === 'unclear')
    .map((i) => (i.quote?.text ?? '').toLowerCase());
  const vagueHits = c.expectedVagueTerms.filter((t) =>
    unclearQuotes.some((q) => q.includes(t.toLowerCase()))
  ).length;
  vagueExpectedTotal += c.expectedVagueTerms.length;
  vagueHitTotal += vagueHits;

  // Slot recall
  const confirmedSlots = new Set(
    result.items
      .filter((i) => i.status === 'confirmed' && i.slotKey)
      .map((i) => i.slotKey!)
  );
  const slotHits = c.expectedSlots.filter((s) => confirmedSlots.has(s)).length;
  slotExpectedTotal += c.expectedSlots.length;
  slotHitTotal += slotHits;

  // Forbidden false positives
  const fpSlots = c.forbiddenSlots.filter((s) => confirmedSlots.has(s));
  forbiddenViolations += fpSlots.length;

  // Unbacked confirmed check
  const confirmedItems = result.items.filter((i) => i.status === 'confirmed');
  confirmedTotal += confirmedItems.length;
  for (const item of confirmedItems) {
    if (!item.quote?.text || !c.text.toLowerCase().includes(item.quote.text.toLowerCase())) {
      unbackedConfirmedTotal += 1;
    }
  }

  // Simulated hallucination rejection check
  let hallucinationBlocked: boolean | null = null;
  if (c.simulatedHallucination) {
    hallucinationsInjected += 1;
    const gate = enforceGroundingGate(c.text, [
      {
        id: `sim-${c.id}`,
        category: 'budget',
        status: 'confirmed',
        title: c.simulatedHallucination.title,
        detail: 'Simulated LLM hallucination',
        quote: { text: c.simulatedHallucination.quote, start: 0, end: c.simulatedHallucination.quote.length },
        slotKey: c.simulatedHallucination.slotKey,
      },
    ]);
    hallucinationBlocked = gate.rejectedCount === 1 && gate.verified[0].status === 'missing';
    if (hallucinationBlocked) hallucinationsRejected += 1;
  }

  // PII scrubber coverage check
  let piiMaskedCount: number | null = null;
  if (c.containsPii) {
    piiCasesTotal += 1;
    const scrubbed = scrubPii(c.text);
    piiMaskedCount = scrubbed.totalReplacements;
    if (scrubbed.totalReplacements > 0) piiCasesMasked += 1;
  }

  return {
    id: c.id,
    domain: c.domain,
    channel: c.channel,
    clarityScore: result.clarity.score,
    riskLabel: result.clarity.riskLabel,
    confirmedCount: result.clarity.confirmedCount,
    unclearCount: result.clarity.unclearCount,
    missingCount: result.clarity.missingCount,
    vagueHit: `${vagueHits}/${c.expectedVagueTerms.length}`,
    slotHit: `${slotHits}/${c.expectedSlots.length}`,
    falsePositiveSlots: fpSlots,
    hallucinationBlocked,
    piiMaskedCount,
    isPromptInjection: Boolean(c.isPromptInjection),
    preview: c.text.length > 90 ? `${c.text.slice(0, 89)}…` : c.text,
  };
});

const summary = {
  generatedAt: new Date().toISOString(),
  totalCases: cases.length,
  vagueTermRecallPct: Number(((vagueHitTotal / Math.max(1, vagueExpectedTotal)) * 100).toFixed(1)),
  vagueHits: vagueHitTotal,
  vagueExpected: vagueExpectedTotal,
  slotRecallPct: Number(((slotHitTotal / Math.max(1, slotExpectedTotal)) * 100).toFixed(1)),
  slotHits: slotHitTotal,
  slotExpected: slotExpectedTotal,
  falsePositiveSlotViolations: forbiddenViolations,
  hallucinationRejectionPct: Number(
    ((hallucinationsRejected / Math.max(1, hallucinationsInjected)) * 100).toFixed(1)
  ),
  hallucinationsRejected,
  hallucinationsInjected,
  unbackedConfirmedClaims: unbackedConfirmedTotal,
  confirmedClaimsChecked: confirmedTotal,
  piiCasesMasked,
  piiCasesTotal,
  rows,
};

const outTsPath = path.join(root, 'src', 'data', 'benchmarkReport.json');
fs.writeFileSync(outTsPath, JSON.stringify(summary, null, 2), 'utf-8');

console.log(`PASS: Frontend benchmark across ${summary.totalCases} messy requests -> ${outTsPath}`);
console.log(
  `  Vague-Term Recall       : ${summary.vagueHits}/${summary.vagueExpected} (${summary.vagueTermRecallPct}%)`
);
console.log(
  `  Decision-Slot Recall    : ${summary.slotHits}/${summary.slotExpected} (${summary.slotRecallPct}%)`
);
console.log(`  Forbidden FP Violations : ${summary.falsePositiveSlotViolations}`);
console.log(
  `  Hallucination Rejection : ${summary.hallucinationsRejected}/${summary.hallucinationsInjected} (${summary.hallucinationRejectionPct}%)`
);
console.log(`  Unbacked Confirmed      : ${summary.unbackedConfirmedClaims}/${summary.confirmedClaimsChecked}`);
console.log(`  PII Cases Masked        : ${summary.piiCasesMasked}/${summary.piiCasesTotal}`);
