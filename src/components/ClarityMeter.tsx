import { CheckCircle2, AlertTriangle, HelpCircle, ShieldAlert } from 'lucide-react';
import type { ClarityBreakdown } from '../types/brief';

interface ClarityMeterProps {
  clarity: ClarityBreakdown;
  baselineScore?: number;
  roundsCount?: number;
}

export function ClarityMeter({ clarity, baselineScore, roundsCount = 0 }: ClarityMeterProps) {
  const hasDelta =
    typeof baselineScore === 'number' && (roundsCount > 0 || clarity.score !== baselineScore);
  const delta = typeof baselineScore === 'number' ? clarity.score - baselineScore : 0;
  const tone =
    clarity.score >= 70
      ? {
          ring: 'text-emerald-600 bg-emerald-50 border-emerald-200',
          bar: 'bg-emerald-500',
          badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        }
      : clarity.score >= 40
        ? {
            ring: 'text-amber-600 bg-amber-50 border-amber-200',
            bar: 'bg-amber-500',
            badge: 'bg-amber-100 text-amber-800 border-amber-300',
          }
        : {
            ring: 'text-rose-600 bg-rose-50 border-rose-200',
            bar: 'bg-rose-500',
            badge: 'bg-rose-100 text-rose-800 border-rose-300',
          };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm print-break-inside-avoid">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-14 h-14 rounded-2xl border-2 flex flex-col items-center justify-center shrink-0 ${tone.ring}`}
            aria-label={`Clarity score ${clarity.score} out of 100`}
          >
            <span className="font-mono text-xl font-extrabold leading-none">
              {clarity.score}
            </span>
            <span className="text-[9px] font-semibold uppercase tracking-wide opacity-80">
              / 100
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">Clarity Score</h3>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${tone.badge}`}
              >
                {clarity.riskLabel}
              </span>
              {hasDelta && (
                <span
                  className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                    delta > 0
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : delta < 0
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {baselineScore} → {clarity.score} ({delta > 0 ? `+${delta}` : delta})
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-0.5 max-w-md leading-relaxed">
              {clarity.explanation}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <div>
              <div className="font-mono text-sm font-bold text-emerald-800 leading-none">
                {clarity.confirmedCount}
              </div>
              <div className="text-[10px] font-medium text-emerald-700 mt-0.5">
                Confirmed
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <div>
              <div className="font-mono text-sm font-bold text-amber-800 leading-none">
                {clarity.unclearCount}
              </div>
              <div className="text-[10px] font-medium text-amber-700 mt-0.5">
                Unclear
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200">
            <HelpCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            <div>
              <div className="font-mono text-sm font-bold text-rose-800 leading-none">
                {clarity.missingCount}
              </div>
              <div className="text-[10px] font-medium text-rose-700 mt-0.5">
                Missing
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-3">
        <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
          <span>Required decision coverage: {clarity.slotCoveragePct}%</span>
          <span className="inline-flex items-center gap-1">
            <ShieldAlert className="w-3 h-3 text-sky-600" aria-hidden="true" />
            <span>No receipt = Not Confirmed</span>
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${tone.bar}`}
            style={{ width: `${clarity.score}%` }}
          />
        </div>
      </div>
    </div>
  );
}
