import { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Quote,
  Pencil,
  Check,
  X,
  ArrowUpCircle,
} from 'lucide-react';
import type { ItemStatus, ReviewItem } from '../types/brief';

interface RequirementsTabProps {
  items: ReviewItem[];
  activeItemId: string | null;
  onSelectItemId: (id: string) => void;
  onUpdateItem: (id: string, patch: Partial<ReviewItem>) => void;
}

type FilterKey = 'all' | ItemStatus;

export function RequirementsTab({
  items,
  activeItemId,
  onSelectItemId,
  onUpdateItem,
}: RequirementsTabProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [promotingStatus, setPromotingStatus] = useState<ItemStatus>('confirmed');

  const counts = {
    all: items.length,
    confirmed: items.filter((i) => i.status === 'confirmed').length,
    unclear: items.filter((i) => i.status === 'unclear').length,
    missing: items.filter((i) => i.status === 'missing').length,
  };

  const filtered = filter === 'all' ? items : items.filter((i) => i.status === filter);

  // Group in clear reading order when showing all
  const ordered =
    filter === 'all'
      ? [
          ...filtered.filter((i) => i.status === 'confirmed'),
          ...filtered.filter((i) => i.status === 'unclear'),
          ...filtered.filter((i) => i.status === 'missing'),
        ]
      : filtered;

  const startEdit = (item: ReviewItem) => {
    setEditingId(item.id);
    setDraftTitle(item.title);
    setDraftNote(item.userNote ?? item.detail);
    setPromotingStatus(item.status);
  };

  const saveEdit = (item: ReviewItem) => {
    onUpdateItem(item.id, {
      title: draftTitle.trim() || item.title,
      userNote: draftNote.trim() || undefined,
      detail: draftNote.trim() || item.detail,
      status: promotingStatus,
      userEdited: true,
    });
    setEditingId(null);
  };

  const statusMeta = {
    confirmed: {
      label: 'Confirmed',
      icon: CheckCircle2,
      card: 'border-emerald-200 bg-white',
      badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      iconColor: 'text-emerald-600',
      quoteBg: 'bg-emerald-50/70 border-emerald-300 text-emerald-950',
    },
    unclear: {
      label: 'Unclear Wording',
      icon: AlertTriangle,
      card: 'border-amber-200 bg-white',
      badge: 'bg-amber-50 text-amber-800 border-amber-200',
      iconColor: 'text-amber-600',
      quoteBg: 'bg-amber-50/70 border-amber-300 text-amber-950',
    },
    missing: {
      label: 'Missing — TBC',
      icon: HelpCircle,
      card: 'border-rose-200 bg-white',
      badge: 'bg-rose-50 text-rose-800 border-rose-200',
      iconColor: 'text-rose-600',
      quoteBg: 'bg-rose-50/70 border-rose-300 text-rose-950',
    },
  };

  return (
    <div className="space-y-4">
      {/* Filter pills */}
      <div className="no-print flex flex-wrap items-center gap-2">
        {(
          [
            ['all', 'All Items'],
            ['confirmed', 'Confirmed'],
            ['unclear', 'Unclear'],
            ['missing', 'Missing'],
          ] as Array<[FilterKey, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              filter === key
                ? 'bg-ink-900 text-white border-ink-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <span>{label}</span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                filter === key ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {counts[key]}
            </span>
          </button>
        ))}
      </div>

      {/* Cards */}
      {ordered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <p className="text-sm font-medium text-slate-700">
            No items in this category yet.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Switch filter to “All Items” to see the full breakdown.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {ordered.map((item) => {
            const meta = statusMeta[item.status];
            const Icon = meta.icon;
            const isActive = activeItemId === item.id;
            const isEditing = editingId === item.id;

            return (
              <article
                key={item.id}
                onClick={() => {
                  if (item.quote && !isEditing) onSelectItemId(item.id);
                }}
                className={`rounded-xl border p-3.5 transition-all print-break-inside-avoid ${
                  meta.card
                } ${item.quote && !isEditing ? 'cursor-pointer hover:border-sky-400' : ''} ${
                  isActive ? 'ring-2 ring-sky-500 border-sky-400' : ''
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-[11px] font-semibold text-slate-600">
                        Status:
                      </label>
                      {(['confirmed', 'unclear', 'missing'] as ItemStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setPromotingStatus(st)}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border capitalize ${
                            promotingStatus === st
                              ? 'bg-ink-900 text-white border-ink-900'
                              : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          {st === 'missing' ? 'Missing / TBC' : st}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm font-semibold rounded-lg border border-slate-300 bg-slate-50"
                      aria-label="Requirement title"
                    />
                    <textarea
                      value={draftNote}
                      onChange={(e) => setDraftNote(e.target.value)}
                      rows={2}
                      placeholder="Add client confirmation note or clarification details..."
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50"
                      aria-label="Requirement note"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(item)}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badge}`}
                        >
                          <Icon className={`w-3 h-3 ${meta.iconColor}`} aria-hidden="true" />
                          <span>{meta.label}</span>
                        </span>
                        <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          {item.category.replace('_', ' ')}
                        </span>
                        {item.userEdited && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                            Edited by you
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          startEdit(item);
                        }}
                        className="no-print inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded-md transition-colors"
                        title="Edit or update status"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 mt-1.5">
                      {item.title}
                    </h4>

                    {item.quote && (
                      <div
                        className={`mt-2 px-2.5 py-1.5 rounded-lg border-l-4 text-xs font-mono flex items-start gap-1.5 ${meta.quoteBg}`}
                      >
                        <Quote className="w-3 h-3 mt-0.5 shrink-0 opacity-70" aria-hidden="true" />
                        <span>“{item.quote.text}”</span>
                      </div>
                    )}

                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      {item.reason ?? item.detail}
                    </p>

                    {item.groundingNote && (
                      <p className="text-[11px] text-rose-700 font-medium mt-1.5">
                        {item.groundingNote}
                      </p>
                    )}

                    {item.status !== 'confirmed' && item.clarificationHint && (
                      <div className="mt-2 pt-2 border-t border-slate-100 flex items-start justify-between gap-2">
                        <p className="text-[11px] text-sky-800">
                          <span className="font-semibold">Ask client:</span>{' '}
                          {item.clarificationHint}
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPromotingStatus('confirmed');
                            setDraftTitle(item.title.replace(/^(Missing|Unclear term):\s*/i, ''));
                            setDraftNote('');
                            setEditingId(item.id);
                          }}
                          className="no-print shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                          title="Resolve and mark confirmed once the client answers"
                        >
                          <ArrowUpCircle className="w-3 h-3" aria-hidden="true" />
                          Resolve
                        </button>
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
