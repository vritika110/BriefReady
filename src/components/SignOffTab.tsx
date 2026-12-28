import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileDown,
  GitCompareArrows,
  Link2,
  Lock,
  Quote,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { BriefAnalysis, ScopeSnapshot } from '../types/brief';
import {
  computeFieldDiffs,
  createScopeSnapshot,
  encodeSnapshotToHash,
  formatSnapshotMarkdown,
  parseSnapshotJson,
} from '../engine/snapshot';
import { downloadTextFile } from '../engine/exporter';
import { scrubPii } from '../engine/piiScrubber';
import { CopyButton } from './CopyButton';

interface SignOffTabProps {
  analysis: BriefAnalysis;
  onLockSnapshot: (snapshot: ScopeSnapshot) => void;
  onOpenSnapshot: (snapshot: ScopeSnapshot) => void;
  onToast: (msg: string) => void;
}

export function SignOffTab({
  analysis,
  onLockSnapshot,
  onOpenSnapshot,
  onToast,
}: SignOffTabProps) {
  const [builderName, setBuilderName] = useState('Team Coderz');
  const [clientName, setClientName] = useState('');
  const [signOffNote, setSignOffNote] = useState('');
  const [redactPii, setRedactPii] = useState(true);
  const [locking, setLocking] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const diffs = computeFieldDiffs(analysis);
  const changedCount = diffs.filter((d) => d.changeType !== 'unchanged').length;
  const promotedCount = diffs.filter((d) => d.changeType === 'promoted').length;
  const piiPreview = scrubPii(
    [analysis.rawRequest, ...(analysis.rounds ?? []).map((r) => r.replyText)].join('\n')
  );
  const locked = analysis.lockedSnapshot;

  const handleLock = async () => {
    setLocking(true);
    try {
      const snap = await createScopeSnapshot(analysis, {
        signedByBuilder: builderName,
        signedByClient: clientName,
        signOffNote,
        redactPii,
      });
      onLockSnapshot(snap);
      onToast('Scope locked with timestamp & SHA-256 hash.');
    } finally {
      setLocking(false);
    }
  };

  const getShareUrl = (snap: ScopeSnapshot) => {
    const { hash, tooLarge } = encodeSnapshotToHash(snap);
    const base = window.location.href.split('#')[0];
    return { url: `${base}${hash}`, tooLarge };
  };

  const handleDownloadJson = (snap: ScopeSnapshot) => {
    const slug = snap.projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    downloadTextFile(
      `briefready-snapshot-${slug || 'scope'}.json`,
      JSON.stringify(snap, null, 2),
      'application/json;charset=utf-8'
    );
    onToast('Downloaded Scope Snapshot JSON.');
  };

  const handleImportFile = async (file: File) => {
    setImportError(null);
    try {
      const text = await file.text();
      const { snapshot, error } = parseSnapshotJson(text);
      if (error || !snapshot) {
        setImportError(error || 'Invalid snapshot file.');
        return;
      }
      onOpenSnapshot(snapshot);
      onToast('Opened imported read-only Scope Snapshot.');
    } catch {
      setImportError('Could not read the selected file.');
    }
  };

  const diffBadge = (type: string) => {
    if (type === 'promoted') {
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    }
    if (type === 'edited') {
      return 'bg-sky-100 text-sky-800 border-sky-300';
    }
    if (type === 'reopened') {
      return 'bg-amber-100 text-amber-800 border-amber-300';
    }
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-5">
      {/* Original vs Edited Diff View */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-sky-600" aria-hidden="true" />
              Original vs. Edited Scope Diff
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Side-by-side comparison between initial auto-extraction and your current confirmed
              scope for explicit client approval.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {promotedCount} promoted
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
              {changedCount}/{diffs.length} changed
            </span>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                <th className="py-2.5 px-3 font-semibold">Decision Slot</th>
                <th className="py-2.5 px-3 font-semibold">Original (Initial Parse)</th>
                <th className="py-2.5 px-3 font-semibold">Current / Final Scope</th>
                <th className="py-2.5 px-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {diffs.map((row) => (
                <tr
                  key={row.slotKey}
                  className={row.changeType === 'promoted' ? 'bg-emerald-50/30' : 'bg-white'}
                >
                  <td className="py-2.5 px-3 font-semibold text-slate-900 align-top whitespace-nowrap">
                    {row.label}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 align-top max-w-[220px]">
                    <span className="block">{row.originalValue}</span>
                    <span className="text-[10px] uppercase font-mono text-slate-400">
                      {row.originalStatus}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-900 align-top max-w-[260px]">
                    <span className="block font-medium">{row.currentValue}</span>
                    {row.quoteText && (
                      <span className="inline-flex items-start gap-1 text-[10px] font-mono text-emerald-800 mt-0.5">
                        <Quote className="w-2.5 h-2.5 mt-0.5 shrink-0" aria-hidden="true" />
                        <span>
                          “{row.quoteText}”
                          {typeof row.sourceRound === 'number' && row.sourceRound > 0
                            ? ` (R${row.sourceRound})`
                            : ''}
                        </span>
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${diffBadge(
                        row.changeType
                      )}`}
                    >
                      {row.changeType}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Lock Scope & Create Shareable Snapshot */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-sky-600" aria-hidden="true" />
              Lock Pre-Kickoff Scope Snapshot
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Generates an immutable timestamp + SHA-256 content hash shareable via URL hash or
              JSON export.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Import JSON
            </button>
          </div>
        </div>

        {importError && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {importError}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="snap-builder" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Builder / Team Name
            </label>
            <input
              id="snap-builder"
              type="text"
              value={builderName}
              onChange={(e) => setBuilderName(e.target.value)}
              placeholder="e.g., Team Coderz"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white"
            />
          </div>
          <div>
            <label htmlFor="snap-client" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Client Approver Name (optional)
            </label>
            <input
              id="snap-client"
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g., Priya Sharma"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label htmlFor="snap-note" className="block text-[11px] font-semibold text-slate-600 mb-1">
            Pre-Kickoff Approval Note (optional)
          </label>
          <input
            id="snap-note"
            type="text"
            value={signOffNote}
            onChange={(e) => setSignOffNote(e.target.value)}
            placeholder="e.g., Approved for v1 kickoff — 2 revision rounds included."
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white"
          />
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-xl bg-sky-50/60 border border-sky-200 cursor-pointer">
          <input
            type="checkbox"
            checked={redactPii}
            onChange={(e) => setRedactPii(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-sky-600 shrink-0"
          />
          <span className="text-xs text-slate-700 leading-relaxed">
            <strong className="text-slate-900">Redact PII in shareable snapshot</strong> (recommended)
            — replaces emails, phones, URLs &amp; personal names with placeholders like{' '}
            <code className="font-mono text-[11px]">[EMAIL_1]</code>.{' '}
            <span className="text-sky-800 font-semibold">
              {piiPreview.totalReplacements} PII item(s) detected in this brief.
            </span>
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={locking}
            onClick={() => void handleLock()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-ink-900 hover:bg-slate-800 disabled:bg-slate-400 text-white shadow-sm"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            {locking ? 'Locking Snapshot…' : locked ? 'Re-Lock Updated Snapshot' : 'Lock Scope & Generate Snapshot'}
          </button>
        </div>
      </section>

      {/* Active Locked Snapshot Record */}
      {locked && (() => {
        const { url, tooLarge } = getShareUrl(locked);
        return (
          <section className="bg-emerald-50/60 rounded-2xl border-2 border-emerald-300 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Scope Locked — Pre-Kickoff Record</span>
                </div>
                <p className="text-xs text-slate-700 mt-1">
                  Locked on <strong>{new Date(locked.lockedAt).toLocaleString()}</strong> ·{' '}
                  {locked.signedByBuilder} ↔ {locked.signedByClient}
                </p>
                <p className="font-mono text-[10px] text-slate-600 mt-1 break-all">
                  ID: {locked.snapshotId} · SHA-256: {locked.contentHash.slice(0, 24)}…
                </p>
              </div>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-white text-emerald-800 border border-emerald-300">
                {locked.baselineScore} → {locked.finalScore}/100
              </span>
            </div>

            {tooLarge && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                This snapshot is quite large for a URL hash. Sharing via <strong>Download JSON</strong>{' '}
                is recommended so messaging apps don&apos;t truncate the link.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenSnapshot(locked)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-ink-900 hover:bg-slate-800 text-white"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Open Read-Only View
              </button>

              <CopyButton
                text={url}
                label="Copy Share Link"
                variant="primary"
                onCopied={() => onToast('Copied read-only snapshot URL hash link.')}
              />

              <button
                type="button"
                onClick={() => handleDownloadJson(locked)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300"
              >
                <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                Download .json
              </button>

              <CopyButton
                text={formatSnapshotMarkdown(locked)}
                label="Copy Sign-Off MD"
                onCopied={() => onToast('Copied signed scope summary Markdown.')}
              />
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-white/80 rounded-lg px-2.5 py-1.5 border border-emerald-200">
              <Link2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              <span className="truncate font-mono">{url}</span>
            </div>
          </section>
        );
      })()}
    </div>
  );
}
