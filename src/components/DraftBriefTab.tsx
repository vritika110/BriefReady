import { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Plus,
  Trash2,
  Quote,
  FileText,
  ListChecks,
} from 'lucide-react';
import type { BriefAnalysis, BriefField, ChecklistItem } from '../types/brief';
import { formatChecklistText, formatDraftBriefMarkdown } from '../engine/exporter';
import { CopyButton } from './CopyButton';

interface DraftBriefTabProps {
  analysis: BriefAnalysis;
  onUpdateTitle: (title: string) => void;
  onUpdateField: (id: string, patch: Partial<BriefField>) => void;
  onToggleChecklist: (id: string) => void;
  onUpdateChecklistLabel: (id: string, label: string) => void;
  onAddChecklistItem: (label: string, status: 'confirmed' | 'tbc') => void;
  onDeleteChecklistItem: (id: string) => void;
  onToggleChecklistStatus: (id: string) => void;
  onSelectQuoteItem: (quoteText: string) => void;
  onToast: (msg: string) => void;
}

export function DraftBriefTab({
  analysis,
  onUpdateTitle,
  onUpdateField,
  onToggleChecklist,
  onUpdateChecklistLabel,
  onAddChecklistItem,
  onDeleteChecklistItem,
  onToggleChecklistStatus,
  onSelectQuoteItem,
  onToast,
}: DraftBriefTabProps) {
  const [newItemText, setNewItemText] = useState('');
  const [newItemStatus, setNewItemStatus] = useState<'confirmed' | 'tbc'>('confirmed');

  const handleAdd = () => {
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    onAddChecklistItem(trimmed, newItemStatus);
    setNewItemText('');
    onToast('Added deliverable to checklist.');
  };

  const statusBadge = (status: BriefField['status']) => {
    if (status === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
          Confirmed
        </span>
      );
    }
    if (status === 'unclear') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
          Unclear
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <HelpCircle className="w-3 h-3" aria-hidden="true" />
        To be confirmed
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Editable Draft Brief */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm print-break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-600" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              Editable Draft Brief
            </h3>
          </div>
          <CopyButton
            text={formatDraftBriefMarkdown(analysis)}
            label="Copy Brief"
            onCopied={() => onToast('Copied draft brief as Markdown.')}
            className="no-print"
          />
        </div>

        <div className="mb-4">
          <label
            htmlFor="brief-project-title"
            className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1"
          >
            Project Title (editable)
          </label>
          <input
            id="brief-project-title"
            type="text"
            value={analysis.projectTitle}
            onChange={(e) => onUpdateTitle(e.target.value)}
            className="w-full px-3 py-2 text-base font-bold text-slate-900 bg-slate-50 focus:bg-white rounded-xl border border-slate-300"
          />
          <p className="text-xs text-slate-500 mt-1.5">
            Unresolved fields stay explicitly marked as{' '}
            <strong className="text-rose-700">To be confirmed</strong> until you edit or confirm them with the client.
          </p>
        </div>

        <div className="space-y-3">
          {analysis.briefFields.map((field) => (
            <div
              key={field.id}
              className={`rounded-xl border p-3 transition-colors ${
                field.status === 'confirmed'
                  ? 'border-emerald-200 bg-emerald-50/20'
                  : field.status === 'unclear'
                    ? 'border-amber-200 bg-amber-50/20'
                    : 'border-rose-200/80 bg-rose-50/20'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor={`field-${field.id}`}
                  className="text-xs font-bold text-slate-800"
                >
                  {field.label}
                </label>
                <div className="flex items-center gap-1.5">
                  {statusBadge(field.status)}
                  {field.userEdited && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                      Edited
                    </span>
                  )}
                </div>
              </div>

              <textarea
                id={`field-${field.id}`}
                value={field.value}
                onChange={(e) => {
                  const val = e.target.value;
                  const isStillTbc = /^to be confirmed/i.test(val.trim());
                  onUpdateField(field.id, {
                    value: val,
                    userEdited: true,
                    status: isStillTbc
                      ? field.status === 'unclear'
                        ? 'unclear'
                        : 'missing'
                      : 'confirmed',
                  });
                }}
                rows={field.value.length > 72 ? 2 : 1}
                className="w-full px-2.5 py-1.5 text-sm text-slate-800 bg-white rounded-lg border border-slate-200 focus:border-sky-400 resize-y"
              />

              {field.quote && (
                <button
                  type="button"
                  onClick={() => onSelectQuoteItem(field.quote!.text)}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 hover:text-sky-700 transition-colors"
                >
                  <Quote className="w-3 h-3" aria-hidden="true" />
                  <span>Source: “{field.quote.text}”</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Editable Deliverables Checklist */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm print-break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-sky-600" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              Deliverables Checklist
            </h3>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {analysis.checklist.filter((c) => c.checked).length}/{analysis.checklist.length} done
            </span>
          </div>
          <CopyButton
            text={formatChecklistText(analysis)}
            label="Copy Checklist"
            onCopied={() => onToast('Copied deliverables checklist.')}
            className="no-print"
          />
        </div>

        <ul className="space-y-2">
          {analysis.checklist.map((item: ChecklistItem) => (
            <li
              key={item.id}
              className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                item.checked
                  ? 'bg-slate-50 border-slate-200 opacity-75'
                  : item.status === 'confirmed'
                    ? 'bg-emerald-50/30 border-emerald-200'
                    : 'bg-rose-50/20 border-rose-200'
              }`}
            >
              <input
                type="checkbox"
                checked={item.checked}
                onChange={() => onToggleChecklist(item.id)}
                className="w-4 h-4 rounded border-slate-300 text-sky-600 accent-sky-600 shrink-0"
                aria-label={`Mark "${item.label}" complete`}
              />

              <input
                type="text"
                value={item.label}
                onChange={(e) => onUpdateChecklistLabel(item.id, e.target.value)}
                className={`flex-1 min-w-0 bg-transparent text-sm focus:bg-white focus:px-2 focus:py-0.5 rounded border border-transparent focus:border-sky-300 ${
                  item.checked ? 'line-through text-slate-500' : 'text-slate-800'
                }`}
                aria-label="Checklist item label"
              />

              <button
                type="button"
                onClick={() => onToggleChecklistStatus(item.id)}
                title="Toggle Confirmed / To be confirmed status"
                className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${
                  item.status === 'confirmed'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200'
                    : 'bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-200'
                }`}
              >
                {item.status === 'confirmed' ? 'Confirmed' : 'TBC'}
              </button>

              <button
                type="button"
                onClick={() => onDeleteChecklistItem(item.id)}
                className="no-print p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors shrink-0"
                title="Remove checklist item"
                aria-label={`Remove "${item.label}"`}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>

        {/* Add new deliverable */}
        <div className="no-print mt-3 pt-3 border-t border-slate-100 flex flex-wrap sm:flex-nowrap items-center gap-2">
          <input
            type="text"
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAdd();
            }}
            placeholder="Add a deliverable (e.g., Responsive Contact Form, SEO Meta Tags)…"
            className="flex-1 min-w-[180px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white"
          />
          <select
            value={newItemStatus}
            onChange={(e) => setNewItemStatus(e.target.value as 'confirmed' | 'tbc')}
            className="px-2.5 py-2 text-xs font-medium rounded-xl border border-slate-300 bg-slate-50"
            aria-label="New deliverable status"
          >
            <option value="confirmed">Confirmed</option>
            <option value="tbc">To be confirmed</option>
          </select>
          <button
            type="button"
            onClick={handleAdd}
            disabled={!newItemText.trim()}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-xl bg-ink-900 hover:bg-slate-800 disabled:bg-slate-300 text-white transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
      </section>
    </div>
  );
}
