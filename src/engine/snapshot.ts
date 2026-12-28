import type {
  BriefAnalysis,
  FieldDiffRow,
  OriginalFieldBaseline,
  ScopeSnapshot,
} from '../types/brief.ts';
import { scrubPii } from './piiScrubber.ts';

export const SNAPSHOT_HASH_PREFIX = '#snapshot=';
const MAX_HASH_LENGTH = 28000;

/**
 * Compute Original vs. Current field-level diff rows for client sign-off.
 */
export function computeFieldDiffs(analysis: BriefAnalysis): FieldDiffRow[] {
  const baselineMap = new Map<string, OriginalFieldBaseline>();
  for (const b of analysis.baselineFields ?? []) {
    baselineMap.set(b.slotKey, b);
  }

  return analysis.briefFields.map((field) => {
    const orig = baselineMap.get(field.slotKey);
    if (!orig) {
      return {
        slotKey: field.slotKey,
        label: field.label,
        originalValue: 'To be confirmed',
        originalStatus: 'missing',
        currentValue: field.value,
        currentStatus: field.status,
        changeType: field.status === 'confirmed' ? 'promoted' : 'edited',
        quoteText: field.quote?.text,
        sourceRound: field.resolvedInRound,
      };
    }

    const valueChanged = orig.value.trim() !== field.value.trim();
    const statusChanged = orig.status !== field.status;

    let changeType: FieldDiffRow['changeType'] = 'unchanged';
    if (valueChanged || statusChanged) {
      if (orig.status !== 'confirmed' && field.status === 'confirmed') {
        changeType = 'promoted';
      } else if (orig.status === 'confirmed' && field.status !== 'confirmed') {
        changeType = 'reopened';
      } else {
        changeType = 'edited';
      }
    }

    return {
      slotKey: field.slotKey,
      label: field.label,
      originalValue: orig.value,
      originalStatus: orig.status,
      currentValue: field.value,
      currentStatus: field.status,
      changeType,
      quoteText: field.quote?.text,
      sourceRound: field.resolvedInRound,
    };
  });
}

/**
 * Deterministic SHA-256 hex digest using Web Crypto when available,
 * with a clean synchronous FNV-1a double-hash fallback for restricted contexts.
 */
export async function computeContentHash(payload: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(payload);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall through to deterministic JS digest
  }
  return fallbackDigest(payload);
}

export function fallbackDigest(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}${payload.length.toString(16).padStart(8, '0')}`;
}

export interface CreateSnapshotOptions {
  signedByBuilder?: string;
  signedByClient?: string;
  signOffNote?: string;
  redactPii?: boolean;
  lockedAt?: string;
}

/**
 * Build an immutable, locked Scope Sign-Off Snapshot ready for URL hash sharing or JSON export.
 */
export async function createScopeSnapshot(
  analysis: BriefAnalysis,
  options: CreateSnapshotOptions = {}
): Promise<ScopeSnapshot> {
  const lockedAt = options.lockedAt ?? new Date().toISOString();
  const redact = Boolean(options.redactPii);
  const sanitize = (txt: string) => (redact ? scrubPii(txt).redactedText : txt);

  const diffs = computeFieldDiffs(analysis).map((d) => ({
    ...d,
    originalValue: sanitize(d.originalValue),
    currentValue: sanitize(d.currentValue),
    quoteText: d.quoteText ? sanitize(d.quoteText) : undefined,
  }));

  const corePayload = {
    schemaVersion: '1.0' as const,
    snapshotId: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    lockedAt,
    signedByBuilder: options.signedByBuilder?.trim() || 'Builder / Team',
    signedByClient: options.signedByClient?.trim() || 'Pending Client Sign-Off',
    signOffNote: options.signOffNote?.trim() || '',
    domain: analysis.domain,
    projectTitle: sanitize(analysis.projectTitle),
    rawRequest: sanitize(analysis.rawRequest),
    baselineScore: analysis.baselineScore ?? analysis.clarity.score,
    finalScore: analysis.clarity.score,
    riskLabel: analysis.clarity.riskLabel,
    clarity: analysis.clarity,
    briefFields: analysis.briefFields.map((f) => ({
      ...f,
      value: sanitize(f.value),
      quote: f.quote ? { ...f.quote, text: sanitize(f.quote.text) } : undefined,
    })),
    checklist: analysis.checklist.map((c) => ({
      ...c,
      label: sanitize(c.label),
      quote: c.quote ? { ...c.quote, text: sanitize(c.quote.text) } : undefined,
    })),
    diffs,
    rounds: (analysis.rounds ?? []).map((r) => ({
      roundNumber: r.roundNumber,
      receivedAt: r.receivedAt,
      channel: r.channel,
      replyText: sanitize(r.replyText),
      beforeScore: r.beforeScore,
      afterScore: r.afterScore,
      scoreDelta: r.scoreDelta,
      matchedCount: r.matchedSlots.length,
    })),
    changeLogCount: (analysis.changeLog ?? []).length,
    piiRedactedInSnapshot: redact,
  };

  const contentHash = await computeContentHash(JSON.stringify(corePayload));
  return {
    ...corePayload,
    contentHash,
  };
}

/**
 * Recompute SHA-256 integrity hash over canonical snapshot fields to detect
 * any post-lock tampering in imported JSON files or shared URL hashes.
 */
export async function verifySnapshotIntegrity(
  snapshot: ScopeSnapshot
): Promise<{ verified: boolean; expectedHash: string }> {
  const { contentHash, ...corePayload } = snapshot;
  const expectedHash = await computeContentHash(JSON.stringify(corePayload));
  return {
    verified: expectedHash === contentHash,
    expectedHash,
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSnapshotToHash(snapshot: ScopeSnapshot): {
  hash: string;
  tooLarge: boolean;
} {
  const json = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(json);
  const encoded = bytesToBase64Url(bytes);
  const hash = `${SNAPSHOT_HASH_PREFIX}${encoded}`;
  return { hash, tooLarge: hash.length > MAX_HASH_LENGTH };
}

export function isValidSnapshotShape(value: unknown): value is ScopeSnapshot {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  return (
    s.schemaVersion === '1.0' &&
    typeof s.snapshotId === 'string' &&
    typeof s.lockedAt === 'string' &&
    typeof s.contentHash === 'string' &&
    typeof s.projectTitle === 'string' &&
    typeof s.rawRequest === 'string' &&
    Array.isArray(s.briefFields) &&
    Array.isArray(s.checklist) &&
    Array.isArray(s.diffs) &&
    typeof s.finalScore === 'number' &&
    s.clarity !== null &&
    typeof s.clarity === 'object'
  );
}

export function decodeSnapshotFromHash(hash: string): {
  snapshot: ScopeSnapshot | null;
  error?: string;
} {
  if (!hash || !hash.startsWith(SNAPSHOT_HASH_PREFIX)) {
    return { snapshot: null };
  }
  if (hash.length > MAX_HASH_LENGTH * 2) {
    return { snapshot: null, error: 'Snapshot link is too large to decode safely.' };
  }
  const encoded = hash.slice(SNAPSHOT_HASH_PREFIX.length).trim();
  if (!encoded) {
    return { snapshot: null, error: 'Snapshot link is empty.' };
  }
  try {
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const parsed: unknown = JSON.parse(json);
    if (!isValidSnapshotShape(parsed)) {
      return {
        snapshot: null,
        error: 'Snapshot link is invalid or from an unsupported format version.',
      };
    }
    return { snapshot: parsed };
  } catch {
    return {
      snapshot: null,
      error: 'Could not decode snapshot link — it may be truncated or corrupted.',
    };
  }
}

export function parseSnapshotJson(rawJson: string): {
  snapshot: ScopeSnapshot | null;
  error?: string;
} {
  if (!rawJson.trim()) {
    return { snapshot: null, error: 'Snapshot JSON file is empty.' };
  }
  if (rawJson.length > 500_000) {
    return { snapshot: null, error: 'Snapshot file exceeds maximum safe size (500 KB).' };
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isValidSnapshotShape(parsed)) {
      return {
        snapshot: null,
        error: 'JSON file is not a valid BriefReady Scope Snapshot (schema v1.0).',
      };
    }
    return { snapshot: parsed };
  } catch {
    return { snapshot: null, error: 'Invalid JSON syntax in snapshot file.' };
  }
}

export function formatSnapshotMarkdown(snapshot: ScopeSnapshot): string {
  const delta = snapshot.finalScore - snapshot.baselineScore;
  const deltaStr = delta >= 0 ? `+${delta}` : `${delta}`;
  const lines = [
    `# Locked Scope Sign-Off Snapshot — ${snapshot.projectTitle}`,
    '',
    `- **Snapshot ID:** \`${snapshot.snapshotId}\``,
    `- **Locked At:** ${snapshot.lockedAt}`,
    `- **Content Hash (SHA-256):** \`${snapshot.contentHash}\``,
    `- **Builder / Team:** ${snapshot.signedByBuilder}`,
    `- **Client Approver:** ${snapshot.signedByClient}`,
    `- **Clarity Score:** ${snapshot.baselineScore} → ${snapshot.finalScore}/100 (${deltaStr}) · ${snapshot.riskLabel}`,
    `- **PII Redacted:** ${snapshot.piiRedactedInSnapshot ? 'Yes' : 'No'}`,
  ];
  if (snapshot.signOffNote) {
    lines.push(`- **Sign-Off Note:** ${snapshot.signOffNote}`);
  }
  lines.push('', '## Original vs. Final Scope Diff', '');
  for (const d of snapshot.diffs) {
    const tag = d.changeType.toUpperCase();
    lines.push(`- **${d.label}** [${tag}]`);
    lines.push(`  - Original (${d.originalStatus}): ${d.originalValue}`);
    lines.push(`  - Final (${d.currentStatus}): ${d.currentValue}`);
    if (d.quoteText) lines.push(`  - Evidence Quote: "${d.quoteText}"`);
  }
  lines.push('', '## Deliverables Checklist', '');
  for (const c of snapshot.checklist) {
    lines.push(`- [${c.checked ? 'x' : ' '}] ${c.label} (${c.status === 'confirmed' ? 'Confirmed' : 'TBC'})`);
  }
  return lines.join('\n');
}
