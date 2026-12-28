import { useEffect, useState } from 'react';
import {
  FileText,
  ListFilter,
  MessageSquareText,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
  GitCompareArrows,
  BarChart3,
  AlertTriangle,
} from 'lucide-react';
import { SAMPLE_REQUESTS } from './data/samples';
import { analyzeProjectRequest, computeClarityScore } from './engine/analyzer';
import { applyClientReply } from './engine/rebrief';
import { DEFAULT_BACKEND_URL, runHybridAnalysis } from './engine/hybridClient';
import { decodeSnapshotFromHash } from './engine/snapshot';
import type {
  ActiveTab,
  BriefAnalysis,
  BriefField,
  ChangeLogEntry,
  ClientQuestion,
  MessageFormat,
  ProjectDomain,
  QuestionPriority,
  ReplyChannel,
  ReviewItem,
  SampleRequest,
  ScopeSnapshot,
} from './types/brief';
import { Header } from './components/Header';
import { InputPanel } from './components/InputPanel';
import { ClarityMeter } from './components/ClarityMeter';
import { SourceViewer } from './components/SourceViewer';
import { RequirementsTab } from './components/RequirementsTab';
import { DraftBriefTab } from './components/DraftBriefTab';
import { QuestionsTab } from './components/QuestionsTab';
import { RebriefTab } from './components/RebriefTab';
import { SignOffTab } from './components/SignOffTab';
import { BenchmarkTab } from './components/BenchmarkTab';
import { SnapshotView } from './components/SnapshotView';

const STORAGE_KEY_V3 = 'briefready_round3_state_v1';
const STORAGE_KEY_V2 = 'briefready_round2_state_v1';

interface SavedState {
  draftText: string;
  domain: ProjectDomain;
  analysis: BriefAnalysis | null;
  activeTab: ActiveTab;
  messageFormat: MessageFormat;
  useHybridBackend?: boolean;
  backendUrl?: string;
  customPiiTerms?: string;
}

const VALID_TABS = new Set<ActiveTab>([
  'review',
  'brief',
  'questions',
  'rebrief',
  'signoff',
  'benchmark',
]);

function normalizeAnalysis(a: BriefAnalysis): BriefAnalysis {
  return {
    ...a,
    baselineFields:
      a.baselineFields ??
      a.briefFields.map((f) => ({
        slotKey: f.slotKey,
        label: f.label,
        value: f.value,
        status: f.status,
        quoteText: f.quote?.text,
      })),
    baselineScore: typeof a.baselineScore === 'number' ? a.baselineScore : a.clarity.score,
    rounds: Array.isArray(a.rounds) ? a.rounds : [],
    changeLog: Array.isArray(a.changeLog) ? a.changeLog : [],
    engineMeta: a.engineMeta ?? { mode: 'offline-deterministic' },
    lockedSnapshot: a.lockedSnapshot ?? null,
  };
}

function createInitialState(): SavedState {
  try {
    const rawV3 = localStorage.getItem(STORAGE_KEY_V3);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<SavedState>;
      if (parsed && typeof parsed.draftText === 'string' && parsed.domain) {
        return {
          draftText: parsed.draftText,
          domain: parsed.domain,
          analysis: parsed.analysis ? normalizeAnalysis(parsed.analysis) : null,
          activeTab:
            parsed.activeTab && VALID_TABS.has(parsed.activeTab)
              ? parsed.activeTab
              : 'review',
          messageFormat: parsed.messageFormat === 'email' ? 'email' : 'whatsapp',
          useHybridBackend: Boolean(parsed.useHybridBackend),
          backendUrl: parsed.backendUrl || DEFAULT_BACKEND_URL,
          customPiiTerms: parsed.customPiiTerms || '',
        };
      }
    }

    // Seamless migration from Round 2 localStorage
    const rawV2 = localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<SavedState>;
      if (parsed && parsed.analysis && typeof parsed.draftText === 'string' && parsed.domain) {
        return {
          draftText: parsed.draftText,
          domain: parsed.domain,
          analysis: normalizeAnalysis(parsed.analysis),
          activeTab: 'review',
          messageFormat: parsed.messageFormat === 'email' ? 'email' : 'whatsapp',
          useHybridBackend: false,
          backendUrl: DEFAULT_BACKEND_URL,
          customPiiTerms: '',
        };
      }
    }
  } catch {
    // Corrupted storage — fall back cleanly to starter sample
  }

  const starter = SAMPLE_REQUESTS[0];
  return {
    draftText: starter.text,
    domain: starter.domain,
    analysis: analyzeProjectRequest(starter.text, starter.domain),
    activeTab: 'review',
    messageFormat: 'whatsapp',
    useHybridBackend: false,
    backendUrl: DEFAULT_BACKEND_URL,
    customPiiTerms: '',
  };
}

function appendChangeLog(
  prev: BriefAnalysis,
  entry: Omit<ChangeLogEntry, 'id' | 'timestamp' | 'round'>
): ChangeLogEntry[] {
  const newEntry: ChangeLogEntry = {
    id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toISOString(),
    round: (prev.rounds ?? []).length,
    ...entry,
  };
  return [newEntry, ...(prev.changeLog ?? [])];
}

export function App() {
  const [initial] = useState<SavedState>(() => createInitialState());
  const [draftText, setDraftText] = useState<string>(initial.draftText);
  const [domain, setDomain] = useState<ProjectDomain>(initial.domain);
  const [analysis, setAnalysis] = useState<BriefAnalysis | null>(initial.analysis);
  const [activeTab, setActiveTab] = useState<ActiveTab>(initial.activeTab);
  const [messageFormat, setMessageFormat] = useState<MessageFormat>(initial.messageFormat);
  const [useHybridBackend, setUseHybridBackend] = useState<boolean>(
    Boolean(initial.useHybridBackend)
  );
  const [backendUrl, setBackendUrl] = useState<string>(
    initial.backendUrl || DEFAULT_BACKEND_URL
  );
  const [customPiiTerms, setCustomPiiTerms] = useState<string>(
    initial.customPiiTerms || ''
  );
  const [hybridLoading, setHybridLoading] = useState<boolean>(false);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [undoState, setUndoState] = useState<{
    draftText: string;
    domain: ProjectDomain;
    analysis: BriefAnalysis | null;
    activeTab: ActiveTab;
  } | null>(null);
  const [viewingSnapshot, setViewingSnapshot] = useState<ScopeSnapshot | null>(null);
  const [hashError, setHashError] = useState<string | null>(null);

  // Check URL hash on initial load and hashchange for read-only Scope Snapshots
  useEffect(() => {
    const readHash = () => {
      const hash = window.location.hash;
      if (!hash || !hash.startsWith('#snapshot=')) {
        setHashError(null);
        return;
      }
      const { snapshot, error } = decodeSnapshotFromHash(hash);
      if (snapshot) {
        setViewingSnapshot(snapshot);
        setHashError(null);
      } else if (error) {
        setHashError(error);
      }
    };
    readHash();
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, []);

  // Persist workspace locally in browser (zero server storage)
  useEffect(() => {
    try {
      const payload: SavedState = {
        draftText,
        domain,
        analysis,
        activeTab,
        messageFormat,
        useHybridBackend,
        backendUrl,
        customPiiTerms,
      };
      localStorage.setItem(STORAGE_KEY_V3, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [
    draftText,
    domain,
    analysis,
    activeTab,
    messageFormat,
    useHybridBackend,
    backendUrl,
    customPiiTerms,
  ]);

  const showToast = (msg: string, durationMs = 2800) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, durationMs);
  };

  const runAnalysis = async (
    text = draftText,
    nextDomain = domain,
    forceHybrid = useHybridBackend
  ) => {
    if (text.trim().length < 5) {
      showToast('Paste a client message first (at least 5 characters).');
      return;
    }

    if (forceHybrid) {
      setHybridLoading(true);
      try {
        const parsedCustom = customPiiTerms
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const result = await runHybridAnalysis(text, nextDomain, {
          backendUrl,
          maskPii: true,
          customPiiTerms: parsedCustom,
        });
        setAnalysis(result);
        setActiveItemId(null);
        showToast(
          result.engineMeta?.mode === 'hybrid-llm'
            ? `Hybrid LLM reviewed (${result.engineMeta.provider}) — 0 unbacked claims.`
            : 'Reviewed with deterministic fallback (no LLM key configured).'
        );
      } finally {
        setHybridLoading(false);
      }
      return;
    }

    const result = analyzeProjectRequest(text, nextDomain);
    setAnalysis(result);
    setActiveItemId(null);
    setActiveTab('review');
    showToast(
      `Reviewed: ${result.clarity.confirmedCount} confirmed · ${result.clarity.unclearCount} unclear · ${result.clarity.missingCount} missing.`
    );
  };

  const handleLoadSample = (sample: SampleRequest) => {
    setDraftText(sample.text);
    setDomain(sample.domain);
    const result = analyzeProjectRequest(sample.text, sample.domain);
    setAnalysis(result);
    setActiveItemId(null);
    setActiveTab('review');
    showToast(`Loaded sample: ${sample.label}`);
  };

  const handleReset = () => {
    if (analysis || draftText.trim()) {
      setUndoState({ draftText, domain, analysis, activeTab });
    }
    setDraftText('');
    setAnalysis(null);
    setActiveItemId(null);
    setActiveTab('review');
    setHashError(null);
    try {
      localStorage.removeItem(STORAGE_KEY_V3);
      localStorage.removeItem(STORAGE_KEY_V2);
    } catch {
      // Ignore
    }
    showToast('Cleared — paste a new request (or click Undo).', 6000);
  };

  const handleUndoReset = () => {
    if (!undoState) return;
    setDraftText(undoState.draftText);
    setDomain(undoState.domain);
    setAnalysis(undoState.analysis);
    setActiveTab(undoState.activeTab);
    setUndoState(null);
    setToast(null);
  };

  const handleUpdateReviewItem = (id: string, patch: Partial<ReviewItem>) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const oldItem = prev.items.find((it) => it.id === id);
      const items = prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it));
      const target = items.find((it) => it.id === id);

      const briefFields = target?.slotKey
        ? prev.briefFields.map((f) => {
            if (f.slotKey !== target.slotKey) return f;
            return {
              ...f,
              status: target.status,
              value:
                target.status === 'confirmed'
                  ? target.userNote || target.title
                  : target.status === 'unclear'
                    ? `To be confirmed — ${target.title}`
                    : 'To be confirmed',
              userEdited: true,
            };
          })
        : prev.briefFields;

      const resolvedSlots = new Set(
        briefFields.filter((f) => f.status === 'confirmed').map((f) => f.slotKey)
      );
      const clarity = computeClarityScore(
        prev.domain,
        items,
        resolvedSlots,
        prev.clarity.rejectedUnverifiedCount
      );

      const changeLog =
        oldItem && target
          ? appendChangeLog(prev, {
              kind: 'manual_edit',
              label: `Edited “${target.title}”`,
              before: `${oldItem.status.toUpperCase()}: ${oldItem.title}`,
              after: `${target.status.toUpperCase()}: ${target.title}`,
            })
          : prev.changeLog;

      return { ...prev, items, briefFields, clarity, changeLog };
    });
    showToast('Updated requirement & Clarity Score.');
  };

  // Fixed Round 2 loose end: editing a BriefField now syncs ReviewItem, logs audit entry, and recalculates Clarity Score!
  const handleUpdateBriefField = (id: string, patch: Partial<BriefField>) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const oldField = prev.briefFields.find((f) => f.id === id);
      const briefFields = prev.briefFields.map((f) =>
        f.id === id ? { ...f, ...patch } : f
      );
      const updatedField = briefFields.find((f) => f.id === id);

      const items = updatedField
        ? prev.items.map((it) => {
            if (it.slotKey !== updatedField.slotKey) return it;
            if (updatedField.status === 'confirmed' && it.status !== 'confirmed') {
              return {
                ...it,
                status: 'confirmed' as const,
                title: updatedField.value,
                userEdited: true,
              };
            }
            if (updatedField.status !== 'confirmed' && it.status === 'confirmed' && it.userEdited) {
              return {
                ...it,
                status: updatedField.status,
                userEdited: true,
              };
            }
            return it;
          })
        : prev.items;

      const resolvedSlots = new Set(
        briefFields.filter((f) => f.status === 'confirmed').map((f) => f.slotKey)
      );
      const clarity = computeClarityScore(
        prev.domain,
        items,
        resolvedSlots,
        prev.clarity.rejectedUnverifiedCount
      );

      const changeLog =
        oldField && updatedField && oldField.status !== updatedField.status
          ? appendChangeLog(prev, {
              kind: 'manual_edit',
              label: `Updated brief field “${updatedField.label}”`,
              before: `${oldField.status.toUpperCase()}: ${oldField.value}`,
              after: `${updatedField.status.toUpperCase()}: ${updatedField.value}`,
            })
          : prev.changeLog;

      return { ...prev, briefFields, items, clarity, changeLog };
    });
  };

  const handleApplyReply = (replyText: string, channel: ReplyChannel) => {
    if (!analysis) {
      return { duplicate: false, error: 'Analyze an initial client request first.' };
    }
    const result = applyClientReply(analysis, replyText, channel);
    if (result.error) {
      return { duplicate: false, error: result.error };
    }
    setAnalysis(result.analysis);
    if (result.duplicate) {
      showToast('Duplicate reply skipped cleanly.');
      return { duplicate: true };
    }
    const delta = result.round?.scoreDelta ?? 0;
    showToast(
      `Round ${result.round?.roundNumber} applied! Clarity ${delta >= 0 ? '+' : ''}${delta} pts.`
    );
    return {
      duplicate: false,
      scoreDelta: delta,
      matchedCount: result.round?.matchedSlots.length ?? 0,
    };
  };

  const handleLockSnapshot = (snapshot: ScopeSnapshot) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lockedSnapshot: snapshot,
        changeLog: appendChangeLog(prev, {
          kind: 'scope_locked',
          label: `Locked pre-kickoff Scope Snapshot`,
          after: `${snapshot.snapshotId} (${snapshot.finalScore}/100)`,
          note: `Hash: ${snapshot.contentHash.slice(0, 16)}…`,
        }),
      };
    });
  };

  const handleCloneSnapshotToDraft = (snapshot: ScopeSnapshot) => {
    const cloned = analyzeProjectRequest(snapshot.rawRequest, snapshot.domain);
    const mergedFields = cloned.briefFields.map((field) => {
      const snapField = snapshot.briefFields.find((f) => f.slotKey === field.slotKey);
      return snapField ? { ...snapField } : field;
    });
    const resolvedSlots = new Set(
      mergedFields.filter((f) => f.status === 'confirmed').map((f) => f.slotKey)
    );
    setDraftText(snapshot.rawRequest);
    setDomain(snapshot.domain);
    setAnalysis({
      ...cloned,
      projectTitle: `${snapshot.projectTitle} (Copy)`,
      briefFields: mergedFields,
      checklist: snapshot.checklist.map((c) => ({ ...c })),
      clarity: computeClarityScore(snapshot.domain, cloned.items, resolvedSlots, 0),
      lockedSnapshot: null,
    });
    setViewingSnapshot(null);
    if (window.location.hash.startsWith('#snapshot=')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setActiveTab('brief');
    showToast('Cloned locked snapshot into a new editable draft.');
  };

  const handleUpdateTitle = (projectTitle: string) => {
    setAnalysis((prev) => (prev ? { ...prev, projectTitle } : prev));
  };

  const handleToggleChecklist = (id: string) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            checklist: prev.checklist.map((c) =>
              c.id === id ? { ...c, checked: !c.checked } : c
            ),
          }
        : prev
    );
  };

  const handleUpdateChecklistLabel = (id: string, label: string) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            checklist: prev.checklist.map((c) => (c.id === id ? { ...c, label } : c)),
          }
        : prev
    );
  };

  const handleAddChecklistItem = (label: string, status: 'confirmed' | 'tbc') => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            checklist: [
              ...prev.checklist,
              {
                id: `chk-user-${Date.now()}`,
                label,
                status,
                checked: false,
                userAdded: true,
              },
            ],
          }
        : prev
    );
  };

  const handleDeleteChecklistItem = (id: string) => {
    setAnalysis((prev) =>
      prev ? { ...prev, checklist: prev.checklist.filter((c) => c.id !== id) } : prev
    );
  };

  const handleToggleChecklistStatus = (id: string) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            checklist: prev.checklist.map((c) =>
              c.id === id
                ? { ...c, status: c.status === 'confirmed' ? 'tbc' : 'confirmed' }
                : c
            ),
          }
        : prev
    );
  };

  const handleToggleQuestionInclude = (id: string) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) =>
              q.id === id ? { ...q, include: !q.include } : q
            ),
          }
        : prev
    );
  };

  const handleUpdateQuestion = (id: string, patch: Partial<ClientQuestion>) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
          }
        : prev
    );
  };

  const handleAddQuestion = (
    priority: QuestionPriority,
    topic: string,
    question: string
  ) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            questions: [
              {
                id: `q-user-${Date.now()}`,
                priority,
                topic,
                question,
                whyItMatters: 'Added manually during brief review.',
                include: true,
                userAdded: true,
              },
              ...prev.questions,
            ],
          }
        : prev
    );
  };

  const handleDeleteQuestion = (id: string) => {
    setAnalysis((prev) =>
      prev ? { ...prev, questions: prev.questions.filter((q) => q.id !== id) } : prev
    );
  };

  const handleSelectQuoteByText = (quoteText: string) => {
    if (!analysis) return;
    const match = analysis.items.find(
      (it) => it.quote && it.quote.text.toLowerCase() === quoteText.toLowerCase()
    );
    if (match) {
      setActiveItemId(match.id);
      setActiveTab('review');
    }
  };

  // Dedicated Read-Only Locked Snapshot View
  if (viewingSnapshot) {
    return (
      <>
        <SnapshotView
          snapshot={viewingSnapshot}
          onExit={() => {
            setViewingSnapshot(null);
            if (window.location.hash.startsWith('#snapshot=')) {
              history.replaceState(null, '', window.location.pathname + window.location.search);
            }
          }}
          onCloneToDraft={handleCloneSnapshotToDraft}
          onToast={showToast}
        />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="no-print fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ink-900 text-white text-xs font-medium shadow-lg border border-slate-700"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>{toast}</span>
          </div>
        )}
      </>
    );
  }

  const isDirty = Boolean(
    analysis &&
      (draftText.trim() !== analysis.rawRequest.trim() || domain !== analysis.domain)
  );
  const roundsCount = analysis?.rounds?.length ?? 0;
  const openQuestionsCount = analysis ? analysis.questions.filter((q) => q.include).length : 0;
  const isSnapshotDrifted = Boolean(
    analysis?.lockedSnapshot &&
      (analysis.lockedSnapshot.finalScore !== analysis.clarity.score ||
        analysis.lockedSnapshot.briefFields.some((sf) => {
          const cur = analysis.briefFields.find((f) => f.slotKey === sf.slotKey);
          return cur && (cur.value !== sf.value || cur.status !== sf.status);
        }))
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Header
        analysis={analysis}
        messageFormat={messageFormat}
        onReset={handleReset}
        onToast={showToast}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {hashError && (
          <div
            role="alert"
            className="no-print bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
              {hashError}
            </span>
            <button
              type="button"
              onClick={() => {
                setHashError(null);
                history.replaceState(null, '', window.location.pathname + window.location.search);
              }}
              className="font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Core Input Area */}
        <InputPanel
          draftText={draftText}
          domain={domain}
          onDraftChange={setDraftText}
          onDomainChange={(nextDomain) => {
            setDomain(nextDomain);
            if (analysis && draftText.trim() === analysis.rawRequest.trim()) {
              void runAnalysis(draftText, nextDomain);
            }
          }}
          onAnalyze={() => void runAnalysis()}
          onLoadSample={handleLoadSample}
          isDirty={isDirty}
          compact={Boolean(analysis)}
          useHybridBackend={useHybridBackend}
          onToggleHybridBackend={setUseHybridBackend}
          hybridLoading={hybridLoading}
          customPiiTerms={customPiiTerms}
        />

        {analysis ? (
          <>
            {/* Compact 3-step journey stepper for first-time judges/users */}
            <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('review')}
                className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-left transition-colors ${
                  activeTab === 'review' || activeTab === 'brief' || activeTab === 'questions'
                    ? 'bg-sky-50 border-sky-300 text-sky-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-ink-900 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  <strong className="block text-[11px]">Review &amp; Clarify</strong>
                  <span className="text-[10px] opacity-75">Inspect quotes &amp; send P0 questions</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('rebrief')}
                className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-left transition-colors ${
                  activeTab === 'rebrief'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  <strong className="block text-[11px]">Re-Brief Client Reply</strong>
                  <span className="text-[10px] opacity-75">
                    {roundsCount > 0 ? `${roundsCount} round(s) applied` : 'Promote TBC items with quotes'}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('signoff')}
                className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-left transition-colors ${
                  activeTab === 'signoff'
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-amber-600 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>
                  <strong className="block text-[11px]">Diff &amp; Lock Sign-Off</strong>
                  <span className="text-[10px] opacity-75">
                    {analysis.lockedSnapshot ? 'Snapshot locked' : 'Shareable URL hash / JSON'}
                  </span>
                </span>
              </button>
            </div>

            {/* Clarity Summary Strip */}
            {isSnapshotDrifted && (
              <div
                role="status"
                className="no-print bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                  Draft modified since Scope Snapshot lock. Re-lock to update the shareable record.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('signoff')}
                  className="font-semibold underline text-amber-950 shrink-0"
                >
                  Open Sign-Off &amp; Diff
                </button>
              </div>
            )}

            <ClarityMeter
              clarity={analysis.clarity}
              baselineScore={analysis.baselineScore}
              roundsCount={roundsCount}
            />

            {/* Main Split-Pane Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start print-full">
              {/* Left Pane: Pinned Immutable Original Request */}
              <div className="lg:col-span-4 xl:col-span-4">
                <SourceViewer
                  analysis={analysis}
                  activeItemId={activeItemId}
                  onSelectItemId={(id) => {
                    setActiveItemId(id);
                    setActiveTab('review');
                  }}
                />
              </div>

              {/* Right Pane: Tabbed Structured Output */}
              <div className="lg:col-span-8 xl:col-span-8 space-y-4">
                <nav
                  aria-label="Brief review sections"
                  className="no-print bg-white rounded-2xl border border-slate-200 p-1.5 shadow-sm flex flex-wrap gap-1"
                >
                  {(
                    [
                      {
                        id: 'review' as ActiveTab,
                        label: 'Review',
                        icon: ListFilter,
                        badge: analysis.items.length,
                        badgeStyle: 'bg-slate-100 text-slate-600',
                      },
                      {
                        id: 'brief' as ActiveTab,
                        label: 'Draft Brief',
                        icon: FileText,
                      },
                      {
                        id: 'questions' as ActiveTab,
                        label: 'Questions',
                        icon: MessageSquareText,
                        badge: openQuestionsCount,
                        badgeStyle: 'bg-rose-100 text-rose-700',
                      },
                      {
                        id: 'rebrief' as ActiveTab,
                        label: 'Re-Brief Loop',
                        icon: RefreshCw,
                        badge: roundsCount > 0 ? `R${roundsCount}` : undefined,
                        badgeStyle: 'bg-emerald-100 text-emerald-700',
                      },
                      {
                        id: 'signoff' as ActiveTab,
                        label: 'Sign-Off & Diff',
                        icon: GitCompareArrows,
                      },
                      {
                        id: 'benchmark' as ActiveTab,
                        label: 'Hybrid & Bench',
                        icon: BarChart3,
                      },
                    ] as Array<{
                      id: ActiveTab;
                      label: string;
                      icon: typeof ListFilter;
                      badge?: number | string;
                      badgeStyle?: string;
                    }>
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex-1 min-w-[105px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-ink-900 text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{tab.label}</span>
                        {tab.badge !== undefined && (
                          <span
                            className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                              active ? 'bg-white/20 text-white' : tab.badgeStyle
                            }`}
                          >
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                {activeTab === 'review' && (
                  <RequirementsTab
                    items={analysis.items}
                    activeItemId={activeItemId}
                    onSelectItemId={setActiveItemId}
                    onUpdateItem={handleUpdateReviewItem}
                  />
                )}

                {activeTab === 'brief' && (
                  <DraftBriefTab
                    analysis={analysis}
                    onUpdateTitle={handleUpdateTitle}
                    onUpdateField={handleUpdateBriefField}
                    onToggleChecklist={handleToggleChecklist}
                    onUpdateChecklistLabel={handleUpdateChecklistLabel}
                    onAddChecklistItem={handleAddChecklistItem}
                    onDeleteChecklistItem={handleDeleteChecklistItem}
                    onToggleChecklistStatus={handleToggleChecklistStatus}
                    onSelectQuoteItem={handleSelectQuoteByText}
                    onToast={showToast}
                  />
                )}

                {activeTab === 'questions' && (
                  <QuestionsTab
                    analysis={analysis}
                    messageFormat={messageFormat}
                    onFormatChange={setMessageFormat}
                    onToggleInclude={handleToggleQuestionInclude}
                    onUpdateQuestion={handleUpdateQuestion}
                    onAddQuestion={handleAddQuestion}
                    onDeleteQuestion={handleDeleteQuestion}
                    onSelectLinkedItem={(itemId) => {
                      setActiveItemId(itemId);
                      setActiveTab('review');
                    }}
                    onToast={showToast}
                  />
                )}

                {activeTab === 'rebrief' && (
                  <RebriefTab
                    analysis={analysis}
                    onApplyReply={handleApplyReply}
                    onGoToSignOff={() => setActiveTab('signoff')}
                  />
                )}

                {activeTab === 'signoff' && (
                  <SignOffTab
                    analysis={analysis}
                    onLockSnapshot={handleLockSnapshot}
                    onOpenSnapshot={(snap) => setViewingSnapshot(snap)}
                    onToast={showToast}
                  />
                )}

                {activeTab === 'benchmark' && (
                  <BenchmarkTab
                    analysis={analysis}
                    useHybridBackend={useHybridBackend}
                    onToggleHybridBackend={setUseHybridBackend}
                    backendUrl={backendUrl}
                    onBackendUrlChange={setBackendUrl}
                    customPiiTerms={customPiiTerms}
                    onCustomPiiTermsChange={setCustomPiiTerms}
                    onRunHybridReview={() => void runAnalysis(draftText, domain, true)}
                    hybridLoading={hybridLoading}
                  />
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 sm:p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="w-6 h-6 text-sky-600" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Ready to review a client request
            </h3>
            <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
              Paste any informal WhatsApp message or email above — or click a sample pill — to
              separate confirmed quotes from unclear wording and missing decisions.
            </p>
          </div>
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-3 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            <strong className="text-slate-700">BriefReady v0.3</strong> · Team Coderz (Vritika
            Rajani, Sakshi Phad, Gayatri Mutha)
          </span>
          <span>
            Client-side PII Scrubber · Offline-safe · Drafts stored in{' '}
            <code className="font-mono">localStorage</code>
          </span>
        </div>
      </footer>

      {/* Accessible toast notification (supports Undo after New Request) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 max-w-sm inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ink-900 text-white text-xs font-medium shadow-lg border border-slate-700"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <button
            type="button"
            onClick={() => {
              setToast(null);
              setUndoState(null);
            }}
            title="Click to dismiss"
            className="text-left leading-snug hover:text-slate-200"
          >
            {toast}
          </button>
          {undoState && (
            <button
              type="button"
              onClick={handleUndoReset}
              className="ml-1 px-2 py-0.5 rounded-md bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-bold shrink-0"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
