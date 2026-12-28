import type {
  BriefAnalysis,
  ChangeLogEntry,
  HybridEngineMeta,
  ProjectDomain,
  ReviewItem,
} from '../types/brief.ts';
import { analyzeProjectRequest, computeClarityScore } from './analyzer.ts';
import { enforceGroundingGate } from './grounding.ts';
import { restorePiiTokens, scrubPii } from './piiScrubber.ts';

export const DEFAULT_BACKEND_URL = 'http://127.0.0.1:8000';
const REQUEST_TIMEOUT_MS = 6000;

interface BackendClaim {
  category: ReviewItem['category'];
  status: 'confirmed' | 'unclear' | 'missing';
  title: string;
  detail: string;
  quote_text?: string | null;
  slot_key?: string | null;
  reason?: string | null;
  clarification_hint?: string | null;
}

interface BackendExtractResponse {
  provider: string;
  model: string;
  mode: 'hybrid-llm' | 'deterministic-fallback';
  claims: BackendClaim[];
  rejected_claims: Array<{ title: string; quote_text?: string; reason: string }>;
  prompt_injection_detected: boolean;
  injection_warnings: string[];
  latency_ms: number;
  note?: string;
}

export async function checkBackendHealth(backendUrl = DEFAULT_BACKEND_URL): Promise<{
  ok: boolean;
  provider?: string;
  llmConfigured?: boolean;
  error?: string;
}> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${backendUrl.replace(/\/$/, '')}/api/health`, {
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = (await res.json()) as {
      status?: string;
      provider?: string;
      llm_configured?: boolean;
    };
    return {
      ok: data.status === 'ok',
      provider: data.provider,
      llmConfigured: data.llm_configured,
    };
  } catch {
    return { ok: false, error: 'Backend offline (using local deterministic engine)' };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Run Hybrid Extraction:
 *  1. Client-side PII Scrubber masks emails, phones, URLs & names BEFORE leaving browser.
 *  2. Sends ONLY redacted text to FastAPI `/api/extract` (with timeout + rate-limit handling).
 *  3. Restores reversible tokens locally and verifies EVERY returned claim through the
 *     client-side Stage 3 Substring Grounding Gate ("No Receipt = Not Confirmed").
 *  4. Falls back cleanly to offline deterministic analysis if backend is unavailable.
 */
export async function runHybridAnalysis(
  rawText: string,
  domain: ProjectDomain,
  options: {
    backendUrl?: string;
    maskPii?: boolean;
    customPiiTerms?: string[];
  } = {}
): Promise<BriefAnalysis> {
  const baseline = analyzeProjectRequest(rawText, domain);
  const backendUrl = (options.backendUrl || DEFAULT_BACKEND_URL).replace(/\/$/, '');
  const maskPii = options.maskPii ?? true;

  // Step 1: Client-side PII scrubbing (tokenMap stays in browser memory only!)
  const scrubbed = maskPii
    ? scrubPii(rawText, { customTerms: options.customPiiTerms })
    : {
        originalText: rawText,
        redactedText: rawText,
        entities: [],
        tokenMap: {},
        totalReplacements: 0,
        countsByCategory: { email: 0, phone: 0, url: 0, name: 0, custom: 0 },
      };

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${backendUrl}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        redacted_text: scrubbed.redactedText,
        domain,
        pii_redacted: maskPii,
        pii_counts: scrubbed.countsByCategory,
      }),
      signal: controller.signal,
    });

    if (res.status === 429) {
      return withFallbackMeta(baseline, {
        mode: 'hybrid-fallback',
        backendUrl,
        piiMaskedCount: scrubbed.totalReplacements,
        note: 'Rate limit reached (429). Fell back to offline deterministic engine cleanly.',
      });
    }

    if (!res.ok) {
      return withFallbackMeta(baseline, {
        mode: 'hybrid-fallback',
        backendUrl,
        piiMaskedCount: scrubbed.totalReplacements,
        note: `Backend returned HTTP ${res.status}. Used offline deterministic engine.`,
      });
    }

    const payload = (await res.json()) as BackendExtractResponse;

    // Step 2: Rehydrate PII tokens locally and convert claims to ReviewItems
    const mappedClaims: ReviewItem[] = (payload.claims ?? []).map((claim, idx) => {
      const restoredTitle = restorePiiTokens(claim.title, scrubbed.tokenMap);
      const restoredDetail = restorePiiTokens(claim.detail, scrubbed.tokenMap);
      const restoredQuote = claim.quote_text
        ? restorePiiTokens(claim.quote_text, scrubbed.tokenMap)
        : undefined;

      return {
        id: `llm-${idx}-${Date.now().toString(36).slice(-4)}`,
        category: claim.category,
        status: claim.status,
        title: restoredTitle,
        detail: restoredDetail,
        quote: restoredQuote
          ? { text: restoredQuote, start: -1, end: -1, sourceRound: 0 }
          : undefined,
        slotKey: claim.slot_key ?? undefined,
        reason: claim.reason ?? undefined,
        clarificationHint: claim.clarification_hint ?? undefined,
        resolvedInRound: 0,
        source: 'llm-verified',
      };
    });

    // Step 3: Client-side Stage 3 Substring Grounding Gate (defense in depth!)
    const { verified, rejectedCount: clientRejected } = enforceGroundingGate(
      rawText,
      mappedClaims
    );

    const existingKeys = new Set(
      baseline.items.map((it) => `${it.slotKey ?? it.category}:${it.quote?.text.toLowerCase() ?? it.title.toLowerCase()}`)
    );

    const mergedItems = [...baseline.items];
    for (const vItem of verified) {
      if (vItem.status !== 'confirmed') continue;
      const key = `${vItem.slotKey ?? vItem.category}:${vItem.quote?.text.toLowerCase() ?? vItem.title.toLowerCase()}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        mergedItems.push(vItem);
      }
    }

    // Remove missing slot cards if LLM verified an exact quote for that slot
    const verifiedSlots = new Set(
      mergedItems.filter((it) => it.status === 'confirmed' && it.slotKey).map((it) => it.slotKey!)
    );
    const cleanedItems = mergedItems.filter(
      (it) => !(it.status === 'missing' && it.slotKey && verifiedSlots.has(it.slotKey))
    );

    // Sync brief fields for newly LLM-confirmed slots
    const updatedFields = baseline.briefFields.map((field) => {
      if (field.status === 'confirmed') return field;
      const match = cleanedItems.find(
        (it) => it.status === 'confirmed' && it.slotKey === field.slotKey && it.source === 'llm-verified'
      );
      if (!match) return field;
      return {
        ...field,
        value: match.title,
        status: 'confirmed' as const,
        quote: match.quote,
        resolvedInRound: 0,
      };
    });

    const totalRejected =
      baseline.clarity.rejectedUnverifiedCount +
      (payload.rejected_claims?.length ?? 0) +
      clientRejected;

    const updatedClarity = computeClarityScore(
      domain,
      cleanedItems,
      verifiedSlots,
      totalRejected
    );

    const logEntries: ChangeLogEntry[] = [...(baseline.changeLog ?? [])];
    if (scrubbed.totalReplacements > 0) {
      logEntries.unshift({
        id: `log-pii-${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        round: 0,
        kind: 'pii_redacted',
        label: `Masked ${scrubbed.totalReplacements} PII item(s) before API call`,
        note: 'Emails, phones, URLs, and names stayed in your browser.',
      });
    }
    if ((payload.rejected_claims?.length ?? 0) + clientRejected > 0) {
      logEntries.unshift({
        id: `log-llm-rej-${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        round: 0,
        kind: 'llm_rejected',
        label: `Grounding Gate blocked ${(payload.rejected_claims?.length ?? 0) + clientRejected} unverified LLM claim(s)`,
        note: 'Zero unbacked claims were promoted to Confirmed.',
      });
    }

    const engineMeta: HybridEngineMeta = {
      mode: payload.mode === 'hybrid-llm' ? 'hybrid-llm' : 'hybrid-fallback',
      backendUrl,
      provider: payload.provider,
      model: payload.model,
      promptInjectionDetected: payload.prompt_injection_detected,
      injectionWarnings: payload.injection_warnings,
      llmClaimCount: payload.claims?.length ?? 0,
      llmRejectedCount: (payload.rejected_claims?.length ?? 0) + clientRejected,
      piiMaskedCount: scrubbed.totalReplacements,
      latencyMs: payload.latency_ms,
      note: payload.note,
    };

    return {
      ...baseline,
      items: cleanedItems,
      briefFields: updatedFields,
      clarity: updatedClarity,
      engineLabel:
        payload.mode === 'hybrid-llm'
          ? `Hybrid LLM (${payload.provider}) + Stage 3 Grounding Gate`
          : 'FastAPI Deterministic Fallback + Stage 3 Grounding Gate',
      engineMeta,
      changeLog: logEntries,
    };
  } catch (err) {
    const reason =
      err instanceof Error && err.name === 'AbortError'
        ? 'Backend request timed out (6s). Using offline deterministic engine.'
        : 'Backend unreachable. Using offline deterministic engine.';
    return withFallbackMeta(baseline, {
      mode: 'hybrid-fallback',
      backendUrl,
      piiMaskedCount: scrubbed.totalReplacements,
      note: reason,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

function withFallbackMeta(
  analysis: BriefAnalysis,
  meta: HybridEngineMeta
): BriefAnalysis {
  return {
    ...analysis,
    engineMeta: meta,
    engineLabel: 'Offline Deterministic Engine + Stage 3 Grounding Gate',
  };
}
