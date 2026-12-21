import { useEffect, useState } from 'react';
import {
  FileText,
  ListFilter,
  MessageSquareText,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { SAMPLE_REQUESTS } from './data/samples';
import { analyzeProjectRequest, computeClarityScore } from './engine/analyzer';
import type {
  ActiveTab,
  BriefAnalysis,
  BriefField,
  ClientQuestion,
  MessageFormat,
  ProjectDomain,
  QuestionPriority,
  ReviewItem,
  SampleRequest,
} from './types/brief';
import { Header } from './components/Header';
import { InputPanel } from './components/InputPanel';
import { ClarityMeter } from './components/ClarityMeter';
import { SourceViewer } from './components/SourceViewer';
import { RequirementsTab } from './components/RequirementsTab';
import { DraftBriefTab } from './components/DraftBriefTab';
import { QuestionsTab } from './components/QuestionsTab';

const STORAGE_KEY = 'briefready_round2_state_v1';

interface SavedState {
  draftText: string;
  domain: ProjectDomain;
  analysis: BriefAnalysis;
  activeTab: ActiveTab;
  messageFormat: MessageFormat;
}

function createInitialState(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedState;
      if (parsed && parsed.analysis && typeof parsed.draftText === 'string') {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  const starter = SAMPLE_REQUESTS[0];
  return {
    draftText: starter.text,
    domain: starter.domain,
    analysis: analyzeProjectRequest(starter.text, starter.domain),
    activeTab: 'review',
    messageFormat: 'whatsapp',
  };
}

export function App() {
  const initial = createInitialState();
  const [draftText, setDraftText] = useState<string>(initial.draftText);
  const [domain, setDomain] = useState<ProjectDomain>(initial.domain);
  const [analysis, setAnalysis] = useState<BriefAnalysis | null>(initial.analysis);
  const [activeTab, setActiveTab] = useState<ActiveTab>(initial.activeTab);
  const [messageFormat, setMessageFormat] = useState<MessageFormat>(initial.messageFormat);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Persist draft locally in browser (zero server storage)
  useEffect(() => {
    if (!analysis) return;
    try {
      const payload: SavedState = {
        draftText,
        domain,
        analysis,
        activeTab,
        messageFormat,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [draftText, domain, analysis, activeTab, messageFormat]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const runAnalysis = (text = draftText, nextDomain = domain) => {
    if (text.trim().length < 5) {
      showToast('Paste a client message first.');
      return;
    }
    const result = analyzeProjectRequest(text, nextDomain);
    setAnalysis(result);
    setActiveItemId(null);
    setActiveTab('review');
    showToast(`Reviewed: ${result.clarity.confirmedCount} confirmed · ${result.clarity.unclearCount} unclear · ${result.clarity.missingCount} missing.`);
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
    setDraftText('');
    setAnalysis(null);
    setActiveItemId(null);
    setActiveTab('review');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    showToast('Cleared — paste a new client request to begin.');
  };

  const handleUpdateReviewItem = (id: string, patch: Partial<ReviewItem>) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it));
      const target = items.find((it) => it.id === id);

      // Sync corresponding draft brief field if the item maps to a slot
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

      const clarity = computeClarityScore(
        prev.domain,
        items,
        undefined,
        prev.clarity.rejectedUnverifiedCount
      );
      return { ...prev, items, briefFields, clarity };
    });
    showToast('Updated requirement & Clarity Score.');
  };

  const handleUpdateBriefField = (id: string, patch: Partial<BriefField>) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const briefFields = prev.briefFields.map((f) =>
        f.id === id ? { ...f, ...patch } : f
      );
      return { ...prev, briefFields };
    });
  };

  const handleUpdateTitle = (projectTitle: string) => {
    setAnalysis((prev) => (prev ? { ...prev, projectTitle } : prev));
  };

  const handleToggleChecklist = (id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        checklist: prev.checklist.map((c) =>
          c.id === id ? { ...c, checked: !c.checked } : c
        ),
      };
    });
  };

  const handleUpdateChecklistLabel = (id: string, label: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        checklist: prev.checklist.map((c) => (c.id === id ? { ...c, label } : c)),
      };
    });
  };

  const handleAddChecklistItem = (label: string, status: 'confirmed' | 'tbc') => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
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
      };
    });
  };

  const handleDeleteChecklistItem = (id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        checklist: prev.checklist.filter((c) => c.id !== id),
      };
    });
  };

  const handleToggleChecklistStatus = (id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        checklist: prev.checklist.map((c) =>
          c.id === id
            ? { ...c, status: c.status === 'confirmed' ? 'tbc' : 'confirmed' }
            : c
        ),
      };
    });
  };

  const handleToggleQuestionInclude = (id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === id ? { ...q, include: !q.include } : q
        ),
      };
    });
  };

  const handleUpdateQuestion = (id: string, patch: Partial<ClientQuestion>) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
      };
    });
  };

  const handleAddQuestion = (
    priority: QuestionPriority,
    topic: string,
    question: string
  ) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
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
      };
    });
  };

  const handleDeleteQuestion = (id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.filter((q) => q.id !== id),
      };
    });
  };

  const handleSelectQuoteByText = (quoteText: string) => {
    if (!analysis) return;
    const match = analysis.items.find(
      (it) => it.quote && it.quote.text.toLowerCase() === quoteText.toLowerCase()
    );
    if (match) setActiveItemId(match.id);
  };

  const isDirty = Boolean(
    analysis &&
      (draftText.trim() !== analysis.rawRequest.trim() || domain !== analysis.domain)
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
        {/* Core Input Area */}
        <InputPanel
          draftText={draftText}
          domain={domain}
          onDraftChange={setDraftText}
          onDomainChange={(nextDomain) => {
            setDomain(nextDomain);
            if (analysis && draftText.trim() === analysis.rawRequest.trim()) {
              runAnalysis(draftText, nextDomain);
            }
          }}
          onAnalyze={() => runAnalysis()}
          onLoadSample={handleLoadSample}
          isDirty={isDirty}
          compact={Boolean(analysis)}
        />

        {analysis ? (
          <>
            {/* Clarity Summary Strip */}
            <ClarityMeter clarity={analysis.clarity} />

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
                  <button
                    type="button"
                    onClick={() => setActiveTab('review')}
                    className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                      activeTab === 'review'
                        ? 'bg-ink-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <ListFilter className="w-4 h-4" aria-hidden="true" />
                    <span>Review Breakdown</span>
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                        activeTab === 'review'
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {analysis.items.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('brief')}
                    className={`flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                      activeTab === 'brief'
                        ? 'bg-ink-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    <span>Draft Brief & Checklist</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('questions')}
                    className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                      activeTab === 'questions'
                        ? 'bg-ink-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <MessageSquareText className="w-4 h-4" aria-hidden="true" />
                    <span>Client Questions</span>
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                        activeTab === 'questions'
                          ? 'bg-sky-500 text-white'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {analysis.questions.filter((q) => q.include).length}
                    </span>
                  </button>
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
                    }}
                    onToast={showToast}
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
              Paste any informal WhatsApp message or email above — or click a sample pill — to separate confirmed quotes from unclear wording and missing decisions.
            </p>
          </div>
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-3 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            <strong className="text-slate-700">BriefReady v0.2</strong> · Team Coderz (Vritika Rajani, Sakshi Phad, Gayatri Mutha)
          </span>
          <span>
            Local-only processing · Drafts saved in your browser <code className="font-mono">localStorage</code> · Zero server storage
          </span>
        </div>
      </footer>

      {/* Accessible toast notification */}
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
    </div>
  );
}

export default App;
