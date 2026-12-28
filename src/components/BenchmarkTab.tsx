import { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  EyeOff,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { BriefAnalysis } from '../types/brief';
import benchmarkReport from '../data/benchmarkReport.json';
import { scrubPii } from '../engine/piiScrubber';
import { checkBackendHealth, DEFAULT_BACKEND_URL } from '../engine/hybridClient';

interface BenchmarkTabProps {
  analysis: BriefAnalysis;
  useHybridBackend: boolean;
  onToggleHybridBackend: (enabled: boolean) => void;
  backendUrl: string;
  onBackendUrlChange: (url: string) => void;
  customPiiTerms: string;
  onCustomPiiTermsChange: (val: string) => void;
  onRunHybridReview: () => void;
  hybridLoading: boolean;
}

export function BenchmarkTab({
  analysis,
  useHybridBackend,
  onToggleHybridBackend,
  backendUrl,
  onBackendUrlChange,
  customPiiTerms,
  onCustomPiiTermsChange,
  onRunHybridReview,
  hybridLoading,
}: BenchmarkTabProps) {
  const [healthStatus, setHealthStatus] = useState<{
    checked: boolean;
    ok: boolean;
    message: string;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  const [domainFilter, setDomainFilter] = useState<string>('all');

  const parsedCustom = customPiiTerms
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const scrubbed = scrubPii(analysis.rawRequest, { customTerms: parsedCustom });

  const handleCheckHealth = async () => {
    setChecking(true);
    try {
      const res = await checkBackendHealth(backendUrl || DEFAULT_BACKEND_URL);
      setHealthStatus({
        checked: true,
        ok: res.ok,
        message: res.ok
          ? `Online · Provider: ${res.provider ?? 'fallback'} · LLM key configured: ${res.llmConfigured ? 'Yes' : 'No (deterministic fallback active)'}`
          : res.error || 'Offline — using browser deterministic engine.',
      });
    } finally {
      setChecking(false);
    }
  };

  const filteredRows =
    domainFilter === 'all'
      ? benchmarkReport.rows
      : benchmarkReport.rows.filter((r) => r.domain === domainFilter);

  return (
    <div className="space-y-5">
      {/* Hybrid FastAPI + LLM Control Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Server className="w-4 h-4 text-sky-600" aria-hidden="true" />
              Server-Backed Hybrid LLM Pipeline (FastAPI + Pydantic v2)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
              Optional Stage 2 Gemini / OpenAI JSON mode extraction with prompt-injection isolation,
              sliding-window rate limiting (20 req/min), and mandatory Stage 3 Substring Grounding
              Gate. Automatically falls back offline if the server is stopped.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200 cursor-pointer text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={useHybridBackend}
              onChange={(e) => onToggleHybridBackend(e.target.checked)}
              className="accent-sky-600"
            />
            <span>Use Hybrid API</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={backendUrl}
            onChange={(e) => onBackendUrlChange(e.target.value)}
            aria-label="FastAPI backend URL"
            placeholder={DEFAULT_BACKEND_URL}
            className="flex-1 min-w-[220px] px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-slate-50 focus:bg-white"
          />
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheckHealth()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
          >
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            {checking ? 'Checking…' : 'Check Health'}
          </button>
          <button
            type="button"
            disabled={hybridLoading}
            onClick={onRunHybridReview}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-ink-900 hover:bg-slate-800 disabled:bg-slate-400 text-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${hybridLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            {hybridLoading ? 'Running…' : 'Run Hybrid Extraction'}
          </button>
        </div>

        {healthStatus && (
          <div
            className={`text-xs px-3 py-2 rounded-xl border font-medium ${
              healthStatus.ok
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {healthStatus.message}
          </div>
        )}

        {analysis.engineMeta && (
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 text-xs flex flex-wrap items-center gap-x-5 gap-y-1.5 text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <Cpu className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
              Active: {analysis.engineMeta.mode}
            </span>
            {analysis.engineMeta.provider && <span>Provider: {analysis.engineMeta.provider}</span>}
            {typeof analysis.engineMeta.latencyMs === 'number' && (
              <span>Latency: {analysis.engineMeta.latencyMs}ms</span>
            )}
            {typeof analysis.engineMeta.piiMaskedCount === 'number' && (
              <span>PII masked before call: {analysis.engineMeta.piiMaskedCount}</span>
            )}
            {analysis.engineMeta.promptInjectionDetected && (
              <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                Prompt-injection isolated
              </span>
            )}
            {analysis.engineMeta.note && (
              <span className="w-full text-[11px] text-slate-500">{analysis.engineMeta.note}</span>
            )}
          </div>
        )}
      </section>

      {/* Client-Side PII Scrubber Live Preview */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <EyeOff className="w-4 h-4 text-sky-600" aria-hidden="true" />
              Client-Side PII Scrubber (Reversible Tokens)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Emails, phones, URLs, personal names, and custom terms are masked in your browser
              before any optional API call. Token map never leaves your device.
            </p>
          </div>
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
            {scrubbed.totalReplacements} masked
          </span>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px]">
          <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
            Emails: <strong>{scrubbed.countsByCategory.email}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
            Phones: <strong>{scrubbed.countsByCategory.phone}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
            URLs: <strong>{scrubbed.countsByCategory.url}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
            Names: <strong>{scrubbed.countsByCategory.name}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
            Custom: <strong>{scrubbed.countsByCategory.custom}</strong>
          </span>
        </div>

        <div>
          <label
            htmlFor="custom-pii-terms"
            className="block text-[11px] font-semibold text-slate-600 mb-1"
          >
            Custom terms to mask (comma-separated, optional)
          </label>
          <input
            id="custom-pii-terms"
            type="text"
            value={customPiiTerms}
            onChange={(e) => onCustomPiiTermsChange(e.target.value)}
            placeholder="e.g., SweetCrumb, InternalProjectX"
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              Original (Browser Only)
            </div>
            <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
              {analysis.rawRequest}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 mb-1">
              Redacted Payload (Safe for AI)
            </div>
            <p className="text-slate-800 whitespace-pre-wrap font-mono leading-relaxed">
              {scrubbed.redactedText}
            </p>
          </div>
        </div>
      </section>

      {/* 28-Case Messy-Request Benchmark Report */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              {benchmarkReport.totalCases}-Case Messy-Request Benchmark Suite
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Generated from <code className="font-mono">benchmark/cases.json</code> covering sparse
              WhatsApp DMs, partial emails, tentative clauses, PII messages, prompt-injection
              attempts, and simulated LLM hallucinations.
            </p>
          </div>
          <select
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            aria-label="Filter benchmark cases by domain"
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50"
          >
            <option value="all">All domains ({benchmarkReport.totalCases})</option>
            <option value="website">Website</option>
            <option value="webapp">Web App</option>
            <option value="mobile">Mobile App</option>
            <option value="design">Design</option>
            <option value="general">General</option>
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            {
              label: 'Vague Recall',
              val: `${benchmarkReport.vagueTermRecallPct}%`,
              sub: `${benchmarkReport.vagueHits}/${benchmarkReport.vagueExpected}`,
              tone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
            },
            {
              label: 'Slot Recall',
              val: `${benchmarkReport.slotRecallPct}%`,
              sub: `${benchmarkReport.slotHits}/${benchmarkReport.slotExpected}`,
              tone: 'bg-sky-50 border-sky-200 text-sky-900',
            },
            {
              label: 'Unbacked Confirmed',
              val: `${benchmarkReport.unbackedConfirmedClaims}`,
              sub: `of ${benchmarkReport.confirmedClaimsChecked} claims`,
              tone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
            },
            {
              label: 'Hallucinations Blocked',
              val: `${benchmarkReport.hallucinationRejectionPct}%`,
              sub: `${benchmarkReport.hallucinationsRejected}/${benchmarkReport.hallucinationsInjected}`,
              tone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
            },
            {
              label: 'False-Positive Slots',
              val: `${benchmarkReport.falsePositiveSlotViolations}`,
              sub: 'forbidden violations',
              tone: 'bg-slate-50 border-slate-200 text-slate-900',
            },
            {
              label: 'PII Masked',
              val: `${benchmarkReport.piiCasesMasked}/${benchmarkReport.piiCasesTotal}`,
              sub: 'PII test requests',
              tone: 'bg-sky-50 border-sky-200 text-sky-900',
            },
          ].map((stat) => (
            <div key={stat.label} className={`rounded-xl border p-3 ${stat.tone}`}>
              <div className="text-[10px] font-bold uppercase tracking-wide opacity-75">
                {stat.label}
              </div>
              <div className="font-mono text-xl font-extrabold mt-0.5">{stat.val}</div>
              <div className="text-[10px] opacity-80">{stat.sub}</div>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-80 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 px-3">ID</th>
                <th className="py-2 px-3">Domain</th>
                <th className="py-2 px-3">Score</th>
                <th className="py-2 px-3">Vague</th>
                <th className="py-2 px-3">Slots</th>
                <th className="py-2 px-3">Checks</th>
                <th className="py-2 px-3">Request Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                    {row.id}
                  </td>
                  <td className="py-2 px-3 capitalize text-slate-600">{row.domain}</td>
                  <td className="py-2 px-3 font-mono font-semibold">{row.clarityScore}</td>
                  <td className="py-2 px-3 font-mono text-slate-700">{row.vagueHit}</td>
                  <td className="py-2 px-3 font-mono text-slate-700">{row.slotHit}</td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {row.hallucinationBlocked && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold"
                          title="Simulated LLM hallucination blocked"
                        >
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          Hal.
                        </span>
                      )}
                      {row.isPromptInjection && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                          Inj.
                        </span>
                      )}
                      {row.piiMaskedCount !== null && row.piiMaskedCount > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-semibold">
                          PII:{row.piiMaskedCount}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-3 text-slate-500 max-w-xs truncate">{row.preview}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
