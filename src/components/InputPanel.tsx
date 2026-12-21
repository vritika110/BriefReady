import { Sparkles, ClipboardPaste, Trash2 } from 'lucide-react';
import { DOMAIN_OPTIONS } from '../data/domainTemplates';
import { SAMPLE_REQUESTS } from '../data/samples';
import type { ProjectDomain, SampleRequest } from '../types/brief';

interface InputPanelProps {
  draftText: string;
  domain: ProjectDomain;
  onDraftChange: (text: string) => void;
  onDomainChange: (domain: ProjectDomain) => void;
  onAnalyze: () => void;
  onLoadSample: (sample: SampleRequest) => void;
  isDirty: boolean;
  compact?: boolean;
}

export function InputPanel({
  draftText,
  domain,
  onDraftChange,
  onDomainChange,
  onAnalyze,
  onLoadSample,
  isDirty,
  compact = false,
}: InputPanelProps) {
  const charCount = draftText.length;
  const wordCount = draftText.trim() ? draftText.trim().split(/\s+/).length : 0;

  return (
    <section
      aria-label="Paste client project request"
      className={`no-print bg-white rounded-2xl border border-slate-200 shadow-sm ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <ClipboardPaste className="w-4 h-4 text-sky-600" aria-hidden="true" />
          <h2 className="text-sm font-bold text-slate-900">
            1. Paste Client Project Request
          </h2>
          {isDirty && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
              Edited — click Review to update
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="domain-select" className="text-xs font-medium text-slate-500">
            Type:
          </label>
          <select
            id="domain-select"
            value={domain}
            onChange={(e) => onDomainChange(e.target.value as ProjectDomain)}
            className="text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800"
          >
            {DOMAIN_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <textarea
        id="client-request-input"
        value={draftText}
        onChange={(e) => onDraftChange(e.target.value)}
        placeholder='Paste an email, WhatsApp message, or DM — e.g., "Hi! Build a modern website quickly for our business — keep it simple and user-friendly."'
        rows={compact ? 4 : 5}
        maxLength={8000}
        className="w-full rounded-xl border border-slate-300 bg-slate-50/60 focus:bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 resize-y transition-colors"
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mr-1">
            Try sample:
          </span>
          {SAMPLE_REQUESTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onLoadSample(sample)}
              className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 text-slate-600 border border-slate-200 transition-colors"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <span className="text-[11px] font-mono text-slate-400">
            {wordCount}w · {charCount}c
          </span>
          {draftText && (
            <button
              type="button"
              onClick={() => onDraftChange('')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              title="Clear text"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAnalyze}
            disabled={draftText.trim().length < 5}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-ink-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white shadow-sm transition-colors"
          >
            <Sparkles className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <span>Review Request</span>
          </button>
        </div>
      </div>
    </section>
  );
}
