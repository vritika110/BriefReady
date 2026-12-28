import { FileDown, Lock, Printer, RotateCcw, ShieldCheck } from 'lucide-react';
import type { BriefAnalysis, MessageFormat } from '../types/brief';
import { downloadTextFile, formatFullReviewMarkdown } from '../engine/exporter';
import { CopyButton } from './CopyButton';

interface HeaderProps {
  analysis: BriefAnalysis | null;
  messageFormat: MessageFormat;
  onReset: () => void;
  onToast: (msg: string) => void;
}

export function Header({ analysis, messageFormat, onReset, onToast }: HeaderProps) {
  const handleDownloadMd = () => {
    if (!analysis) return;
    const slug = analysis.projectTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadTextFile(
      `briefready-${slug || 'draft-brief'}.md`,
      formatFullReviewMarkdown(analysis, messageFormat)
    );
    onToast('Downloaded Markdown brief.');
  };

  return (
    <header className="no-print sticky top-0 z-30 bg-ink-900 text-white border-b border-slate-800 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-sky-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                BriefReady
              </h1>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-sky-500/20 text-sky-300 border border-sky-500/30">
                v0.3 · Round 3
              </span>
              {analysis?.lockedSnapshot && (
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                  Locked
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              <span className="hidden lg:inline">Evidence-first project brief review · </span>
              <span>Zero silent assumptions</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {analysis && (
            <>
              <div className="hidden md:flex items-center gap-2 mr-1 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700">
                <span className="text-[11px] text-slate-400">Clarity</span>
                <span
                  className={`font-mono text-xs font-bold ${
                    analysis.clarity.score >= 70
                      ? 'text-emerald-400'
                      : analysis.clarity.score >= 40
                        ? 'text-amber-400'
                        : 'text-rose-400'
                  }`}
                >
                  {analysis.clarity.score}/100
                </span>
              </div>

              <CopyButton
                text={formatFullReviewMarkdown(analysis, messageFormat)}
                label="Copy All"
                variant="primary"
                onCopied={() => onToast('Copied full brief, checklist & questions.')}
              />

              <button
                type="button"
                onClick={handleDownloadMd}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors"
                title="Download full review as Markdown"
              >
                <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>.md</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors"
                title="Print or save brief as PDF"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>PDF</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800/70 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
            title="Clear input and start a fresh review"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">New Request</span>
          </button>
        </div>
      </div>
    </header>
  );
}
