import { useState } from 'react';
import {
  MessageSquare,
  Mail,
  Plus,
  Trash2,
  Quote,
} from 'lucide-react';
import type {
  BriefAnalysis,
  ClientQuestion,
  MessageFormat,
  QuestionPriority,
} from '../types/brief';
import { formatClientQuestionsMessage } from '../engine/exporter';
import { CopyButton } from './CopyButton';

interface QuestionsTabProps {
  analysis: BriefAnalysis;
  messageFormat: MessageFormat;
  onFormatChange: (fmt: MessageFormat) => void;
  onToggleInclude: (id: string) => void;
  onUpdateQuestion: (id: string, patch: Partial<ClientQuestion>) => void;
  onAddQuestion: (priority: QuestionPriority, topic: string, question: string) => void;
  onDeleteQuestion: (id: string) => void;
  onSelectLinkedItem: (itemId: string) => void;
  onToast: (msg: string) => void;
}

export function QuestionsTab({
  analysis,
  messageFormat,
  onFormatChange,
  onToggleInclude,
  onUpdateQuestion,
  onAddQuestion,
  onDeleteQuestion,
  onSelectLinkedItem,
  onToast,
}: QuestionsTabProps) {
  const [newPriority, setNewPriority] = useState<QuestionPriority>('P0');
  const [newTopic, setNewTopic] = useState('');
  const [newQuestion, setNewQuestion] = useState('');

  const selectedCount = analysis.questions.filter((q) => q.include).length;
  const formattedPreview = formatClientQuestionsMessage(
    analysis.questions,
    analysis.projectTitle,
    messageFormat
  );

  const handleAdd = () => {
    if (!newQuestion.trim()) return;
    onAddQuestion(
      newPriority,
      newTopic.trim() || 'Custom Clarification',
      newQuestion.trim()
    );
    setNewTopic('');
    setNewQuestion('');
    onToast('Added question to client reply.');
  };

  const badgeStyle: Record<QuestionPriority, string> = {
    P0: 'bg-rose-100 text-rose-800 border-rose-300',
    P1: 'bg-amber-100 text-amber-800 border-amber-300',
    P2: 'bg-sky-100 text-sky-800 border-sky-300',
  };

  const priorityLabel: Record<QuestionPriority, string> = {
    P0: 'P0 · Blocker',
    P1: 'P1 · Scope',
    P2: 'P2 · Polish',
  };

  return (
    <div className="space-y-5">
      {/* Editable question list */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Prioritized Questions for the Client
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Uncheck or edit any question below — the ready-to-send reply updates instantly.
            </p>
          </div>
          <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
            {selectedCount} selected
          </span>
        </div>

        <div className="space-y-2.5">
          {analysis.questions.map((q) => (
            <div
              key={q.id}
              className={`rounded-xl border p-3 transition-colors print-break-inside-avoid ${
                q.include
                  ? 'bg-white border-slate-200'
                  : 'bg-slate-50 border-slate-200/70 opacity-60'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={q.include}
                  onChange={() => onToggleInclude(q.id)}
                  className="mt-1 w-4 h-4 rounded border-slate-300 accent-sky-600 shrink-0"
                  aria-label={`Include question about ${q.topic}`}
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={q.priority}
                        onChange={(e) =>
                          onUpdateQuestion(q.id, {
                            priority: e.target.value as QuestionPriority,
                          })
                        }
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeStyle[q.priority]}`}
                        aria-label={`Priority for ${q.topic}`}
                      >
                        <option value="P0">{priorityLabel.P0}</option>
                        <option value="P1">{priorityLabel.P1}</option>
                        <option value="P2">{priorityLabel.P2}</option>
                      </select>
                      <span className="text-xs font-bold text-slate-900">
                        {q.topic}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {q.linkedItemId && (
                        <button
                          type="button"
                          onClick={() => onSelectLinkedItem(q.linkedItemId!)}
                          className="no-print inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 hover:bg-sky-50 text-slate-600 hover:text-sky-700"
                          title="Highlight source quote"
                        >
                          <Quote className="w-2.5 h-2.5" aria-hidden="true" />
                          Source
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteQuestion(q.id)}
                        className="no-print p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                        title="Delete question"
                        aria-label={`Delete question about ${q.topic}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    value={q.question}
                    onChange={(e) => onUpdateQuestion(q.id, { question: e.target.value })}
                    rows={2}
                    className="w-full px-2.5 py-1.5 text-sm text-slate-800 bg-slate-50 focus:bg-white rounded-lg border border-slate-200 focus:border-sky-400 resize-y"
                    aria-label={`Question text for ${q.topic}`}
                  />

                  <p className="text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-600">Why it matters:</span>{' '}
                    {q.whyItMatters}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Add custom question */}
        <div className="no-print mt-4 pt-3 border-t border-slate-100 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Add custom question
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as QuestionPriority)}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-slate-50"
              aria-label="New question priority"
            >
              <option value="P0">P0 · Blocker</option>
              <option value="P1">P1 · Scope</option>
              <option value="P2">P2 · Polish</option>
            </select>
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Topic (e.g., Hosting)"
              className="w-40 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white"
            />
            <input
              type="text"
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAdd();
              }}
              placeholder="Type your question for the client…"
              className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white"
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={!newQuestion.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-ink-900 hover:bg-slate-800 disabled:bg-slate-300 text-white"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add
            </button>
          </div>
        </div>
      </section>

      {/* Live Ready-to-Send Preview */}
      <section className="bg-ink-900 text-slate-100 rounded-2xl border border-slate-800 p-4 sm:p-5 shadow-sm print-break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-white">
              Ready-to-Send Client Reply
            </h3>
          </div>
          <div className="no-print flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
              <button
                type="button"
                onClick={() => onFormatChange('whatsapp')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  messageFormat === 'whatsapp'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <MessageSquare className="w-3 h-3" aria-hidden="true" />
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => onFormatChange('email')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  messageFormat === 'email'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Mail className="w-3 h-3" aria-hidden="true" />
                Email
              </button>
            </div>

            <CopyButton
              text={formattedPreview}
              label="Copy Message"
              variant="primary"
              onCopied={() =>
                onToast(
                  `Copied ${messageFormat === 'whatsapp' ? 'WhatsApp' : 'Email'} client reply.`
                )
              }
            />
          </div>
        </div>

        <pre className="whitespace-pre-wrap break-words font-sans text-xs sm:text-sm leading-relaxed text-slate-200 bg-slate-800/80 border border-slate-700 rounded-xl p-4 max-h-80 overflow-y-auto">
          {formattedPreview}
        </pre>
      </section>
    </div>
  );
}
