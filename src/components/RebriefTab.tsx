import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  History,
  Mail,
  MessageSquare,
  MessageSquarePlus,
  Quote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { BriefAnalysis, ReplyChannel } from '../types/brief';
import { SAMPLE_REQUESTS } from '../data/samples';

interface RebriefTabProps {
  analysis: BriefAnalysis;
  onApplyReply: (replyText: string, channel: ReplyChannel) => {
    duplicate: boolean;
    error?: string;
    scoreDelta?: number;
    matchedCount?: number;
  };
  onGoToSignOff: () => void;
}

export function RebriefTab({ analysis, onApplyReply, onGoToSignOff }: RebriefTabProps) {
  const [replyText, setReplyText] = useState('');
  const [channel, setChannel] = useState<ReplyChannel>('whatsapp');
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'warn' | 'error';
    message: string;
  } | null>(null);

  const openSlots = analysis.briefFields.filter((f) => f.status !== 'confirmed');
  const rounds = analysis.rounds ?? [];
  const changeLog = analysis.changeLog ?? [];
  const latestRound = rounds[rounds.length - 1];

  const matchingSample = SAMPLE_REQUESTS.find(
    (s) => s.text.trim() === analysis.rawRequest.trim()
  );
  const sampleFollowUp = matchingSample?.sampleFollowUp ?? SAMPLE_REQUESTS[0].sampleFollowUp!;

  const handleSubmit = () => {
    const trimmed = replyText.trim();
    if (trimmed.length < 4) {
      setFeedback({
        tone: 'error',
        message: 'Paste a follow-up client message (at least a few words) before applying.',
      });
      return;
    }
    const result = onApplyReply(trimmed, channel);
    if (result.error) {
      setFeedback({ tone: 'error', message: result.error });
      return;
    }
    if (result.duplicate) {
      setFeedback({
        tone: 'warn',
        message: 'Duplicate reply detected — this exact message was already applied, so no duplicate entries were added.',
      });
      return;
    }
    const delta = result.scoreDelta ?? 0;
    const sign = delta >= 0 ? '+' : '';
    setFeedback({
      tone: 'success',
      message: `Applied Round ${rounds.length + 1} reply: ${result.matchedCount ?? 0} slot(s) promoted with verbatim quotes (Clarity ${sign}${delta}).`,
    });
    setReplyText('');
  };

  const baselineScore = analysis.baselineScore ?? analysis.clarity.score;
  const totalDelta = analysis.clarity.score - baselineScore;

  return (
    <div className="space-y-5">
      {/* Before vs After Delta Banner */}
      <section className="bg-ink-900 text-white rounded-2xl border border-slate-800 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-400">
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Multi-Round Clarification Loop</span>
            </div>
            <h3 className="text-base font-bold">
              {rounds.length === 0
                ? 'Paste the client’s reply to resolve open “To be confirmed” slots'
                : `${rounds.length} follow-up round${rounds.length > 1 ? 's' : ''} applied`}
            </h3>
            <p className="text-xs text-slate-300 max-w-xl">
              Every promoted requirement must pass the Stage 3 Substring Grounding Gate against the
              new reply text — keeping 0% unbacked Confirmed claims across rounds.
            </p>
          </div>

          <div className="flex items-center gap-3 bg-slate-800/90 border border-slate-700 rounded-xl px-4 py-3">
            <div className="text-center">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Before</div>
              <div className="font-mono text-xl font-bold text-slate-200">{baselineScore}</div>
            </div>
            <ArrowRight className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <div className="text-center">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">After</div>
              <div className="font-mono text-xl font-bold text-emerald-400">
                {analysis.clarity.score}
              </div>
            </div>
            <span
              className={`font-mono text-xs font-bold px-2 py-1 rounded-lg border ${
                totalDelta > 0
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : totalDelta < 0
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : 'bg-slate-700 text-slate-300 border-slate-600'
              }`}
            >
              {totalDelta > 0 ? `+${totalDelta}` : totalDelta} pts
            </span>
          </div>
        </div>
      </section>

      {/* Paste Reply Form */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-4 h-4 text-sky-600" aria-hidden="true" />
            <h4 className="text-sm font-bold text-slate-900">
              Paste Follow-Up Client Reply (Round {rounds.length + 1})
            </h4>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
            {(
              [
                ['whatsapp', 'WhatsApp', MessageSquare],
                ['email', 'Email', Mail],
                ['chat', 'Chat', MessageSquarePlus],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setChannel(id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  channel === id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3 h-3" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Open slots pill bar */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
              Open “To be confirmed” slots ({openSlots.length})
            </span>
            {openSlots.length === 0 && (
              <button
                type="button"
                onClick={onGoToSignOff}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                All slots confirmed — proceed to Sign-Off <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
          {openSlots.length === 0 ? (
            <p className="text-xs text-emerald-700 font-medium">
              Every core decision slot is confirmed! You can still paste a client change request or
              lock scope in the Sign-Off tab.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {openSlots.map((slot) => (
                <span
                  key={slot.id}
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                    slot.status === 'unclear'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  {slot.label}
                </span>
              ))}
            </div>
          )}
        </div>

        <textarea
          id="client-followup-input"
          value={replyText}
          onChange={(e) => {
            setReplyText(e.target.value);
            if (feedback) setFeedback(null);
          }}
          rows={4}
          maxLength={8000}
          placeholder='Paste the client’s follow-up reply — e.g., "5 pages: Home, About, Services, Testimonials, Contact. Launch by 25 Feb 2027. Budget is ₹40,000 fixed. We will provide logo and text copy. Done when approved by Rohan with 2 revision rounds."'
          className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 resize-y"
        />

        {feedback && (
          <div
            role="status"
            className={`text-xs font-medium px-3 py-2 rounded-xl border ${
              feedback.tone === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : feedback.tone === 'warn'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setReplyText(sampleFollowUp);
              setFeedback(null);
            }}
            className="text-xs font-medium px-3 py-1.5 rounded-full bg-slate-100 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 text-slate-600 border border-slate-200 transition-colors"
          >
            Load sample client reply
          </button>

          <div className="flex items-center gap-2">
            {latestRound && (
              <button
                type="button"
                onClick={onGoToSignOff}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Review Diff &amp; Sign Off
              </button>
            )}
            <button
              type="button"
              onClick={handleSubmit}
              disabled={replyText.trim().length < 4}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-ink-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white shadow-sm transition-colors"
            >
              <Sparkles className="w-4 h-4 text-sky-400" aria-hidden="true" />
              Apply Reply &amp; Re-Brief
            </button>
          </div>
        </div>
      </section>

      {/* Applied Reply Rounds */}
      {rounds.length > 0 && (
        <section className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 px-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            Reply Round History ({rounds.length})
          </h4>
          {rounds
            .slice()
            .reverse()
            .map((round) => (
              <article
                key={round.roundNumber}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-ink-900 text-white">
                      Round {round.roundNumber}
                    </span>
                    <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      {round.channel}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(round.receivedAt).toLocaleString()}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                      round.scoreDelta > 0
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {round.beforeScore} → {round.afterScore} (
                    {round.scoreDelta >= 0 ? `+${round.scoreDelta}` : round.scoreDelta})
                  </span>
                </div>

                <div className="bg-slate-50 border-l-4 border-slate-400 rounded-r-lg px-3 py-2 text-xs text-slate-700 whitespace-pre-wrap">
                  “{round.replyText}”
                </div>

                {round.matchedSlots.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                      Promoted to Confirmed with NEW Verbatim Quotes ({round.matchedSlots.length})
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {round.matchedSlots.map((m) => (
                        <div
                          key={`${round.roundNumber}-${m.slotKey}`}
                          className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">{m.label}</span>
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              Confirmed
                            </span>
                          </div>
                          <p className="text-xs text-slate-700">{m.newValue}</p>
                          <p className="inline-flex items-start gap-1 text-[11px] font-mono text-emerald-900">
                            <Quote className="w-3 h-3 mt-0.5 shrink-0 opacity-70" aria-hidden="true" />
                            <span>“{m.quote.text}”</span>
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No open slots matched verbatim evidence in this reply. You can also edit fields
                    manually in the Draft Brief tab.
                  </p>
                )}

                <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                  <span>
                    <strong className="text-slate-700">{round.resolvedUnclearQuotes.length}</strong>{' '}
                    unclear phrase(s) clarified
                  </span>
                  <span>
                    <strong className="text-slate-700">{round.answeredQuestionsCount}</strong>{' '}
                    question(s) auto-closed
                  </span>
                  <span>
                    <strong className="text-slate-700">{round.rejectedClaimsCount}</strong>{' '}
                    unverified claim(s) blocked
                  </span>
                </div>
              </article>
            ))}
        </section>
      )}

      {/* Auditable Change Log */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-sky-600" aria-hidden="true" />
            Auditable Change Log
          </h4>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            {changeLog.length} events
          </span>
        </div>

        {changeLog.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
            No changes logged yet. Apply a client reply, edit a requirement, or lock scope to build
            an audit trail.
          </p>
        ) : (
          <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {changeLog.map((entry) => (
              <li
                key={entry.id}
                className="text-xs rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 flex flex-col gap-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{entry.label}</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500">
                    <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                    R{entry.round} · {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                {(entry.before || entry.after) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {entry.before && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                        {entry.before}
                      </span>
                    )}
                    {entry.before && entry.after && (
                      <ArrowRight className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    )}
                    {entry.after && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {entry.after}
                      </span>
                    )}
                  </div>
                )}
                {entry.quote && (
                  <p className="font-mono text-[10px] text-slate-600">Quote: “{entry.quote}”</p>
                )}
                {entry.note && <p className="text-[11px] text-slate-500">{entry.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
