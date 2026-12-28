import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CopyPlus,
  FileDown,
  Lock,
  Printer,
  Quote,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ScopeSnapshot } from '../types/brief';
import {
  encodeSnapshotToHash,
  formatSnapshotMarkdown,
  verifySnapshotIntegrity,
} from '../engine/snapshot';
import { downloadTextFile } from '../engine/exporter';
import { CopyButton } from './CopyButton';

interface SnapshotViewProps {
  snapshot: ScopeSnapshot;
  onExit: () => void;
  onCloneToDraft: (snapshot: ScopeSnapshot) => void;
  onToast: (msg: string) => void;
}

export function SnapshotView({
  snapshot,
  onExit,
  onCloneToDraft,
  onToast,
}: SnapshotViewProps) {
  const [integrity, setIntegrity] = useState<'checking' | 'verified' | 'tampered'>('checking');

  useEffect(() => {
    let active = true;
    setIntegrity('checking');
    void verifySnapshotIntegrity(snapshot).then((res) => {
      if (active) setIntegrity(res.verified ? 'verified' : 'tampered');
    });
    return () => {
      active = false;
    };
  }, [snapshot]);

  const delta = snapshot.finalScore - snapshot.baselineScore;
  const deltaStr = delta > 0 ? `+${delta}` : `${delta}`;
  const { hash } = encodeSnapshotToHash(snapshot);
  const shareUrl = `${window.location.href.split('#')[0]}${hash}`;

  const handleDownloadJson = () => {
    const slug = snapshot.projectTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadTextFile(
      `briefready-snapshot-${slug || 'scope'}.json`,
      JSON.stringify(snapshot, null, 2),
      'application/json;charset=utf-8'
    );
    onToast('Downloaded Scope Snapshot JSON.');
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Sticky read-only banner */}
      <header className="no-print sticky top-0 z-30 bg-ink-900 text-white border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <Lock className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold">Locked Scope Sign-Off Snapshot</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  Read-Only
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Locked {new Date(snapshot.lockedAt).toLocaleString()} · Hash{' '}
                <code className="font-mono">{snapshot.contentHash.slice(0, 12)}…</code>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CopyButton
              text={shareUrl}
              label="Copy Link"
              variant="primary"
              onCopied={() => onToast('Copied snapshot share URL.')}
            />
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              .json
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => onCloneToDraft(snapshot)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-sky-600/20 hover:bg-sky-600/30 text-sky-200 border border-sky-500/40"
            >
              <CopyPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Clone to Draft
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Workspace
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5 flex-1">
        {integrity === 'tampered' && (
          <div
            role="alert"
            className="bg-rose-50 border-2 border-rose-300 text-rose-900 rounded-2xl px-4 py-3 flex items-start gap-2.5 text-xs"
          >
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <strong className="block">Integrity Warning: Snapshot Hash Mismatch</strong>
              <span>
                This snapshot&apos;s contents do not match its locked SHA-256 hash. It may have been
                edited after sign-off — verify directly with the sender before starting work.
              </span>
            </div>
          </div>
        )}

        {/* Summary Card */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  Pre-Kickoff Sign-Off Record · BriefReady v0.3
                </span>
                {integrity === 'verified' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    SHA-256 Verified
                  </span>
                )}
                {integrity === 'tampered' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                    Hash Mismatch
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                {snapshot.projectTitle}
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Builder: <strong>{snapshot.signedByBuilder}</strong> · Client Approver:{' '}
                <strong>{snapshot.signedByClient}</strong>
              </p>
              {snapshot.signOffNote && (
                <p className="mt-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  {snapshot.signOffNote}
                </p>
              )}
            </div>

            <div className="text-right bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                Clarity Score
              </div>
              <div className="font-mono text-2xl font-extrabold text-slate-900">
                {snapshot.finalScore}
                <span className="text-sm text-slate-400">/100</span>
              </div>
              <div className="text-[11px] font-semibold text-emerald-700">
                From {snapshot.baselineScore} ({deltaStr}) · {snapshot.riskLabel}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div>
              <span className="text-slate-500 block">Snapshot ID</span>
              <code className="font-mono font-semibold text-slate-800">{snapshot.snapshotId}</code>
            </div>
            <div>
              <span className="text-slate-500 block">Locked Timestamp (UTC)</span>
              <code className="font-mono font-semibold text-slate-800">{snapshot.lockedAt}</code>
            </div>
            <div>
              <span className="text-slate-500 block">Integrity Hash (SHA-256)</span>
              <code className="font-mono font-semibold text-slate-800 break-all">
                {snapshot.contentHash.slice(0, 20)}…
              </code>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              PII Redaction:{' '}
              <strong className={snapshot.piiRedactedInSnapshot ? 'text-emerald-700' : 'text-amber-700'}>
                {snapshot.piiRedactedInSnapshot ? 'Enabled (emails/phones/URLs/names masked)' : 'Off'}
              </strong>
            </span>
            <CopyButton
              text={formatSnapshotMarkdown(snapshot)}
              label="Copy Markdown"
              onCopied={() => onToast('Copied locked sign-off Markdown.')}
            />
          </div>
        </section>

        {/* Original Request */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-2 print-break-inside-avoid">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Original Client Request (Verbatim{snapshot.piiRedactedInSnapshot ? ', PII Redacted' : ''})
          </h2>
          <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            {snapshot.rawRequest}
          </p>
        </section>

        {/* Original vs Final Diff */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3 print-break-inside-avoid">
          <h2 className="text-sm font-bold text-slate-900">Original vs. Final Scope Diff</h2>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="py-2 px-3">Slot</th>
                  <th className="py-2 px-3">Original</th>
                  <th className="py-2 px-3">Final Approved</th>
                  <th className="py-2 px-3 text-right">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.diffs.map((d) => (
                  <tr key={d.slotKey} className={d.changeType === 'promoted' ? 'bg-emerald-50/30' : ''}>
                    <td className="py-2 px-3 font-semibold text-slate-900 align-top whitespace-nowrap">
                      {d.label}
                    </td>
                    <td className="py-2 px-3 text-slate-600 align-top">{d.originalValue}</td>
                    <td className="py-2 px-3 text-slate-900 align-top font-medium">
                      <div>{d.currentValue}</div>
                      {d.quoteText && (
                        <div className="inline-flex items-start gap-1 text-[10px] font-mono text-emerald-800 mt-0.5">
                          <Quote className="w-2.5 h-2.5 mt-0.5 shrink-0" aria-hidden="true" />
                          <span>“{d.quoteText}”</span>
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right align-top">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                        {d.changeType}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Deliverables Checklist */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-2.5 print-break-inside-avoid">
          <h2 className="text-sm font-bold text-slate-900">Deliverables Checklist</h2>
          <ul className="space-y-1.5">
            {snapshot.checklist.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg bg-slate-50 border border-slate-200"
              >
                <span className="inline-flex items-center gap-2 text-slate-800">
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      item.status === 'confirmed' ? 'text-emerald-600' : 'text-rose-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className={item.checked ? 'line-through text-slate-500' : ''}>
                    {item.label}
                  </span>
                </span>
                <span className="text-[10px] font-semibold uppercase text-slate-500">
                  {item.status === 'confirmed' ? 'Confirmed' : 'TBC'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
