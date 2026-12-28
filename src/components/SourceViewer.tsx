import { useEffect, useRef } from 'react';
import { Quote, Lock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { buildHighlightedSegments } from '../engine/grounding';
import type { BriefAnalysis } from '../types/brief';

interface SourceViewerProps {
  analysis: BriefAnalysis;
  activeItemId: string | null;
  onSelectItemId: (id: string) => void;
}

export function SourceViewer({
  analysis,
  activeItemId,
  onSelectItemId,
}: SourceViewerProps) {
  const segments = buildHighlightedSegments(analysis.rawRequest, analysis.items);
  const activeMarkRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (activeItemId && activeMarkRef.current) {
      activeMarkRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeItemId]);

  const activeItem = activeItemId
    ? analysis.items.find((it) => it.id === activeItemId)
    : null;

  return (
    <aside
      aria-label="Original pasted client request"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col lg:sticky lg:top-20 print-break-inside-avoid"
    >
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Quote className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider truncate">
            Original Request (Pinned)
          </h2>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-300 bg-slate-800 px-2 py-0.5 rounded-full shrink-0">
          <Lock className="w-2.5 h-2.5" aria-hidden="true" />
          Read-only evidence
        </span>
      </div>

      {/* Highlighted verbatim quote text */}
      <div className="p-4 text-[14px] leading-7 text-slate-800 whitespace-pre-wrap break-words border-b border-slate-100 max-h-[340px] overflow-y-auto">
        {segments.map((seg, idx) => {
          if (seg.status === 'plain') {
            return <span key={`${seg.start}-${idx}`}>{seg.text}</span>;
          }

          const isActive = activeItemId !== null && seg.itemIds.includes(activeItemId);
          const isUnclear = seg.status === 'unclear';

          return (
            <mark
              key={`${seg.start}-${idx}`}
              ref={isActive ? activeMarkRef : undefined}
              onClick={() => onSelectItemId(seg.itemIds[0])}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectItemId(seg.itemIds[0]);
                }
              }}
              title={
                isUnclear
                  ? 'Unclear wording — click to inspect why'
                  : 'Confirmed requirement — click to inspect'
              }
              className={`cursor-pointer rounded px-1 py-0.5 transition-all border-b-2 ${
                isUnclear
                  ? 'bg-amber-100/90 border-amber-500 text-amber-950 hover:bg-amber-200'
                  : 'bg-emerald-100/90 border-emerald-500 text-emerald-950 hover:bg-emerald-200'
              } ${
                isActive ? 'ring-2 ring-sky-500 animate-highlight-pulse font-semibold' : ''
              }`}
            >
              {seg.text}
            </mark>
          );
        })}
      </div>

      {/* Legend */}
      <div className="px-4 py-2.5 bg-slate-50 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 border-b border-slate-100">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-emerald-100 border-b-2 border-emerald-500" />
          <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
          <span>Confirmed quote</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-amber-100 border-b-2 border-amber-500" />
          <AlertTriangle className="w-3 h-3 text-amber-600" aria-hidden="true" />
          <span>Unclear wording</span>
        </span>
      </div>

      {/* Active selected quote details */}
      {activeItem && (
        <div className="p-4 bg-sky-50/70 border-t border-sky-200">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
              Selected Evidence ({activeItem.status}
              {activeItem.quote?.sourceRound && activeItem.quote.sourceRound > 0
                ? ` · Round ${activeItem.quote.sourceRound} reply`
                : ''}
              )
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-900">{activeItem.title}</p>
          {activeItem.quote?.sourceRound && activeItem.quote.sourceRound > 0 && (
            <p className="mt-1 px-2 py-1 rounded bg-white border border-sky-200 font-mono text-[11px] text-emerald-900">
              “{activeItem.quote.text}”
            </p>
          )}
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            {activeItem.reason ?? activeItem.detail}
          </p>
        </div>
      )}

      {/* Grounding note */}
      <div className="px-4 py-3 bg-white text-[11px] text-slate-500 leading-relaxed">
        <strong className="text-slate-700">Tip:</strong> Click any highlighted phrase above or any card on the right to jump between the exact quote and its review item.
      </div>
    </aside>
  );
}
