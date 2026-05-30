import { useState, useRef, useEffect } from 'react';
import { v4 as uuid } from 'uuid';
import {
  ChevronLeft, ChevronRight, ChevronDown, ChevronUp,
  TrendingUp, TrendingDown, Wallet, Plus, Pencil, Trash2,
  Check, X, User, RefreshCw,
} from 'lucide-react';
import type { Category, CategoryItem, Entry, ItemFrequency } from '../../types';

interface Props {
  categories: Category[];
  entries: Entry[];
  onSetEntry: (categoryId: string, itemId: string, month: string, amount: number, note?: string) => void;
  onDeleteEntry: (categoryId: string, itemId: string, month: string) => void;
  onAddItem: (categoryId: string, item: CategoryItem) => void;
  onUpdateItem: (categoryId: string, itemId: string, updates: Partial<Omit<CategoryItem, 'id'>>) => void;
  onDeleteItem: (categoryId: string, itemId: string) => void;
  onMoveItem: (fromCategoryId: string, toCategoryId: string, itemId: string) => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatMonth(m: string) {
  const [y, mo] = m.split('-');
  return new Date(Number(y), Number(mo) - 1).toLocaleString('default', {
    month: 'long', year: 'numeric',
  });
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function addMonths(m: string, delta: number) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function fmt(n: number) {
  return '€' + n.toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ── Amount + Note inline editor ───────────────────────────────────────────────

interface AmountCellProps {
  value: number | null;
  note?: string;
  onSave: (amount: number, note?: string) => void;
  onClear: () => void;
}

function AmountCell({ value, note, onSave, onClear }: AmountCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const open = () => {
    setDraft(value != null ? String(value) : '');
    setDraftNote(note ?? '');
    setEditing(true);
  };

  useEffect(() => {
    if (editing && amountRef.current) amountRef.current.focus();
  }, [editing]);

  const commit = () => {
    const num = parseFloat(draft.replace(/,/g, ''));
    if (!isNaN(num) && num >= 0) {
      onSave(num, draftNote.trim() || undefined);
    } else if (draft.trim() === '' || draft.trim() === '0') {
      onClear();
    }
    setEditing(false);
  };

  // Only commit when focus leaves the ENTIRE editing widget
  const handleWrapperBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!wrapperRef.current?.contains(e.relatedTarget as Node)) {
      commit();
    }
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { e.preventDefault(); setEditing(false); }
  };

  if (editing) {
    return (
      <div
        ref={wrapperRef}
        className="flex flex-col gap-1"
        onBlur={handleWrapperBlur}
      >
        <input
          ref={amountRef}
          type="number"
          min="0"
          step="0.01"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKey}
          className="w-full border border-emerald-400 rounded-lg px-2 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-emerald-300"
          placeholder="0.00"
        />
        <input
          type="text"
          value={draftNote}
          onChange={(e) => setDraftNote(e.target.value)}
          onKeyDown={handleKey}
          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-300"
          placeholder="Note (optional)"
        />
      </div>
    );
  }

  return (
    <button
      onClick={open}
      className={`w-full text-right px-3 py-2 rounded-lg text-sm transition-colors ${
        value != null
          ? 'text-slate-800 font-semibold hover:bg-slate-50'
          : 'text-slate-300 hover:bg-slate-50 hover:text-slate-500'
      }`}
      title={note ? `Note: ${note}` : 'Click to enter amount'}
    >
      <span>{value != null ? fmt(value) : '—'}</span>
      {note && (
        <span className="block text-xs text-slate-400 font-normal truncate">{note}</span>
      )}
    </button>
  );
}

// ── Inline form for adding / editing an item ──────────────────────────────────

interface ItemFormResult {
  name: string;
  person: string;
  frequency: ItemFrequency;
  amount?: number;       // used when frequency === 'monthly'
  annualAmount?: number; // used when frequency === 'annual' (0 if cleared)
  note?: string;
  targetCategoryId?: string; // set only when editing and category was changed
}

interface ItemFormProps {
  /** When true, shows frequency toggle + amount/annual fields */
  showAmount?: boolean;
  initial?: {
    name: string;
    person: string;
    frequency?: ItemFrequency;
    amount?: number;
    annualAmount?: number;
    note?: string;
  };
  /** Provide when editing — shows a category reassignment dropdown */
  allCategories?: Category[];
  currentCategoryId?: string;
  onSave: (result: ItemFormResult) => void;
  onCancel: () => void;
}

function ItemForm({ showAmount = false, initial, allCategories, currentCategoryId, onSave, onCancel }: ItemFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [person, setPerson] = useState(initial?.person ?? '');
  const [frequency, setFrequency] = useState<ItemFrequency>(initial?.frequency ?? 'monthly');
  const [amount, setAmount] = useState(
    initial?.amount !== undefined ? String(initial.amount) : ''
  );
  const [annualAmount, setAnnualAmount] = useState(
    initial?.annualAmount !== undefined ? String(initial.annualAmount) : ''
  );
  const [note, setNote] = useState(initial?.note ?? '');
  const [targetCategoryId, setTargetCategoryId] = useState(currentCategoryId ?? '');
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => { nameRef.current?.focus(); }, []);

  const parsedAnnual = parseFloat(annualAmount.replace(/,/g, ''));
  const monthlyHint = !isNaN(parsedAnnual) && parsedAnnual > 0
    ? fmt(parsedAnnual / 12) + '/mo'
    : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const changedCategory = allCategories && targetCategoryId && targetCategoryId !== currentCategoryId
      ? targetCategoryId
      : undefined;

    if (frequency === 'annual') {
      const parsed = parseFloat(annualAmount.replace(/,/g, ''));
      onSave({
        name: name.trim(),
        person: person.trim(),
        frequency: 'annual',
        annualAmount: !isNaN(parsed) && parsed >= 0 ? parsed : 0,
        targetCategoryId: changedCategory,
      });
    } else {
      const parsedAmt = parseFloat(amount.replace(/,/g, ''));
      onSave({
        name: name.trim(),
        person: person.trim(),
        frequency: 'monthly',
        amount: showAmount && !isNaN(parsedAmt) && parsedAmt >= 0 ? parsedAmt : undefined,
        note: showAmount && note.trim() ? note.trim() : undefined,
        targetCategoryId: changedCategory,
      });
    }
  };

  return (
    <form
      onSubmit={submit}
      className="bg-slate-50 border-t border-slate-100 px-4 py-3 space-y-2"
    >
      {/* Row 1: name + person */}
      <div className="flex items-center gap-2">
        <input
          ref={nameRef}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Item name (e.g. Person A's income)"
          className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
          required
        />
        <div className="flex items-center gap-1.5 border border-slate-300 rounded-lg px-2 py-1.5 bg-white">
          <User size={13} className="text-slate-400 shrink-0" />
          <input
            type="text"
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            placeholder="Person (optional)"
            className="w-28 text-sm focus:outline-none text-slate-600 bg-transparent"
          />
        </div>
        {/* Confirm + cancel on the first row when NOT showing amount */}
        {!showAmount && (
          <>
            <button
              type="submit"
              className="p-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors"
              title="Save"
            >
              <Check size={15} />
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
              title="Cancel"
            >
              <X size={15} />
            </button>
          </>
        )}
      </div>

      {/* Category reassignment — only shown when editing an existing item */}
      {allCategories && currentCategoryId && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium shrink-0">Category:</span>
          <select
            value={targetCategoryId}
            onChange={(e) => setTargetCategoryId(e.target.value)}
            className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 text-slate-700"
          >
            {(['income', 'savings', 'expense'] as const).map((type) => {
              const group = allCategories.filter((c) => c.type === type);
              if (group.length === 0) return null;
              const label = type === 'income' ? 'Income' : type === 'savings' ? 'Savings' : 'Expenses';
              return (
                <optgroup key={type} label={label}>
                  {group.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
              );
            })}
          </select>
          {targetCategoryId !== currentCategoryId && (
            <span className="text-xs text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-full px-2 py-0.5 shrink-0 whitespace-nowrap">
              Will move
            </span>
          )}
        </div>
      )}

      {/* Row 2: frequency toggle (only when showAmount) */}
      {showAmount && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium shrink-0">Frequency:</span>
          <div className="flex rounded-lg overflow-hidden border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setFrequency('monthly')}
              className={`px-3 py-1.5 font-medium transition-colors ${
                frequency === 'monthly'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setFrequency('annual')}
              className={`px-3 py-1.5 font-medium transition-colors border-l border-slate-200 ${
                frequency === 'annual'
                  ? 'bg-amber-500 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Annual
            </button>
          </div>
          {frequency === 'annual' && (
            <span className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
              <RefreshCw size={10} className="inline mr-1" />
              Stored on item — no monthly entry needed
            </span>
          )}
        </div>
      )}

      {/* Row 3: amount/annual fields + confirm/cancel */}
      {showAmount && frequency === 'monthly' && (
        <div className="flex items-center gap-2">
          <div className="relative w-36 shrink-0">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none">€</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full border border-slate-300 rounded-lg pl-7 pr-3 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (optional)"
            className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 text-slate-600"
          />
          <button
            type="submit"
            className="p-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors"
            title="Save item"
          >
            <Check size={15} />
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
            title="Cancel"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {showAmount && frequency === 'annual' && (
        <div className="flex items-center gap-2">
          <div className="relative w-44 shrink-0">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none">€</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={annualAmount}
              onChange={(e) => setAnnualAmount(e.target.value)}
              placeholder="0.00 per year"
              className="w-full border border-amber-300 rounded-lg pl-7 pr-3 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
          {monthlyHint && (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5 shrink-0 tabular-nums">
              = {monthlyHint}
            </span>
          )}
          <div className="flex-1" />
          <button
            type="submit"
            className="p-1.5 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors"
            title="Save item"
          >
            <Check size={15} />
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
            title="Cancel"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </form>
  );
}

// ── Single category section ───────────────────────────────────────────────────

interface CategorySectionProps {
  category: Category;
  allCategories: Category[];
  entries: Entry[];
  month: string;
  onSetEntry: Props['onSetEntry'];
  onDeleteEntry: Props['onDeleteEntry'];
  onAddItem: Props['onAddItem'];
  onUpdateItem: Props['onUpdateItem'];
  onDeleteItem: Props['onDeleteItem'];
  onMoveItem: Props['onMoveItem'];
}

function CategorySection({
  category,
  allCategories,
  entries,
  month,
  onSetEntry,
  onDeleteEntry,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onMoveItem,
}: CategorySectionProps) {
  const [expanded, setExpanded] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const getEntry = (itemId: string) =>
    entries.find((e) => e.categoryId === category.id && e.itemId === itemId && e.month === month);

  // Annual items always visible; monthly items follow recurring/ad-hoc logic
  const visibleItems = category.items.filter((item) => {
    if (item.frequency === 'annual') return true;
    if (category.recurring) return true;
    return getEntry(item.id) != null || editingItemId === item.id;
  });

  // Category total: annual items contribute annualAmount/12, monthly items contribute entry amount
  const categoryTotal = category.items.reduce((sum, item) => {
    if (item.frequency === 'annual') return sum + (item.annualAmount ?? 0) / 12;
    return sum + (getEntry(item.id)?.amount ?? 0);
  }, 0);

  const typeStyle = {
    income: { header: 'bg-emerald-50 border-emerald-100', total: 'text-emerald-700', label: 'text-emerald-700' },
    savings: { header: 'bg-blue-50 border-blue-100', total: 'text-blue-700', label: 'text-blue-700' },
    expense: { header: 'bg-red-50 border-red-100', total: 'text-red-600', label: 'text-red-600' },
  }[category.type];

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden mb-3 shadow-sm">
      {/* Category header */}
      <div
        className={`flex items-center gap-3 px-4 py-3 cursor-pointer select-none ${typeStyle.header} border-b border-slate-100`}
        onClick={() => setExpanded((v) => !v)}
      >
        <div
          className="w-3 h-3 rounded-full shrink-0"
          style={{ backgroundColor: category.color }}
        />
        <div className="flex-1 min-w-0">
          <span className="text-sm font-semibold text-slate-800">{category.name}</span>
          {!category.recurring && (
            <span className="ml-2 text-xs text-slate-400 font-normal">(ad-hoc)</span>
          )}
          {category.description && (
            <p className="text-xs text-slate-400 truncate">{category.description}</p>
          )}
        </div>

        <span className={`text-sm font-bold tabular-nums shrink-0 ${typeStyle.total}`}>
          {fmt(categoryTotal)}
        </span>

        {/* Add item button */}
        <button
          onClick={(e) => { e.stopPropagation(); setExpanded(true); setShowAddForm(true); }}
          className="flex items-center gap-1 px-2 py-1 text-xs text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors shrink-0"
          title="Add item to this category"
        >
          <Plus size={13} />
          Add item
        </button>

        <span className="text-slate-300 shrink-0">
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </div>

      {/* Expanded content */}
      {expanded && (
        <>
          {visibleItems.length === 0 && !showAddForm && (
            <div className="px-4 py-4 text-center text-slate-400 text-sm">
              {category.recurring
                ? 'No items yet — click "Add item" to get started.'
                : 'No entries this month — click "Add item" to record one.'}
            </div>
          )}

          {visibleItems.map((item) => {
            const entry = getEntry(item.id);
            const isEditingThisItem = editingItemId === item.id;
            const isAnnual = item.frequency === 'annual';

            return (
              <div key={item.id} className="border-b border-slate-100 last:border-b-0">
                {isEditingThisItem ? (
                  <ItemForm
                    showAmount
                    allCategories={allCategories}
                    currentCategoryId={category.id}
                    initial={{
                      name: item.name,
                      person: item.person ?? '',
                      frequency: item.frequency,
                      amount: entry?.amount,
                      annualAmount: item.annualAmount,
                      note: entry?.note,
                    }}
                    onSave={({ name, person, frequency, amount, annualAmount, note, targetCategoryId }) => {
                      const newCatId = targetCategoryId ?? category.id;
                      // Move first if category changed (retags entries atomically)
                      if (newCatId !== category.id) {
                        onMoveItem(category.id, newCatId, item.id);
                      }
                      if (frequency === 'annual') {
                        onUpdateItem(newCatId, item.id, {
                          name,
                          person: person || undefined,
                          frequency: 'annual',
                          annualAmount: annualAmount ?? 0,
                        });
                        // Remove any entry that might have existed from when it was monthly
                        onDeleteEntry(newCatId, item.id, month);
                      } else {
                        onUpdateItem(newCatId, item.id, {
                          name,
                          person: person || undefined,
                          frequency: 'monthly',
                          annualAmount: undefined,
                        });
                        if (amount !== undefined) {
                          onSetEntry(newCatId, item.id, month, amount, note);
                        } else {
                          onDeleteEntry(newCatId, item.id, month);
                        }
                      }
                      setEditingItemId(null);
                    }}
                    onCancel={() => setEditingItemId(null)}
                  />
                ) : (
                  <div className="flex items-center gap-2 px-4 py-2 hover:bg-slate-50 transition-colors group">
                    {/* Item label */}
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0" />
                      <span className="text-sm text-slate-700">{item.name}</span>
                      {item.person && (
                        <span className="flex items-center gap-1 text-xs text-violet-600 bg-violet-50 border border-violet-200 rounded-full px-2 py-0.5 shrink-0">
                          <User size={10} />
                          {item.person}
                        </span>
                      )}
                      {isAnnual && (
                        <span className="flex items-center gap-1 text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5 shrink-0">
                          <RefreshCw size={10} />
                          Annual
                        </span>
                      )}
                    </div>

                    {/* Amount cell */}
                    <div className="w-44 shrink-0">
                      {isAnnual ? (
                        // Annual items: read-only display
                        <div className="text-right px-3 py-2">
                          <span className="text-sm font-semibold text-slate-800 tabular-nums">
                            {fmt((item.annualAmount ?? 0) / 12)}
                            <span className="text-xs font-normal text-slate-400">/mo</span>
                          </span>
                          <span className="block text-xs text-slate-400 tabular-nums">
                            {fmt(item.annualAmount ?? 0)}/yr
                          </span>
                        </div>
                      ) : (
                        <AmountCell
                          value={entry?.amount ?? null}
                          note={entry?.note}
                          onSave={(amount, note) =>
                            onSetEntry(category.id, item.id, month, amount, note)
                          }
                          onClear={() => onDeleteEntry(category.id, item.id, month)}
                        />
                      )}
                    </div>

                    {/* Item actions */}
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={() => { setEditingItemId(item.id); setShowAddForm(false); }}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                        title={isAnnual ? 'Edit annual item' : 'Rename item'}
                      >
                        <Pencil size={13} />
                      </button>
                      {deleteConfirmId === item.id ? (
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-red-500 font-medium">Delete?</span>
                          <button
                            onClick={() => { onDeleteItem(category.id, item.id); setDeleteConfirmId(null); }}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                          >
                            <Check size={13} />
                          </button>
                          <button
                            onClick={() => setDeleteConfirmId(null)}
                            className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setDeleteConfirmId(item.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete item"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Add item form */}
          {showAddForm && (
            <ItemForm
              showAmount
              onSave={({ name, person, frequency, amount, annualAmount, note }) => {
                const newId = uuid();
                onAddItem(category.id, {
                  id: newId,
                  name,
                  person: person || undefined,
                  frequency,
                  annualAmount: frequency === 'annual' ? (annualAmount ?? 0) : undefined,
                });
                if (frequency === 'monthly' && amount !== undefined) {
                  onSetEntry(category.id, newId, month, amount, note);
                }
                setShowAddForm(false);
              }}
              onCancel={() => setShowAddForm(false)}
            />
          )}
        </>
      )}
    </div>
  );
}

// ── Main view ────────────────────────────────────────────────────────────────

export default function MonthlyEntry({
  categories,
  entries,
  onSetEntry,
  onDeleteEntry,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onMoveItem,
}: Props) {
  const [month, setMonth] = useState(currentMonth);

  const entriesForMonth = entries.filter((e) => e.month === month);

  // Sum for a type: entry amounts + annual item monthly portions
  const sumByType = (type: 'income' | 'expense' | 'savings') => {
    const cats = categories.filter((c) => c.type === type);
    const entryTotal = entriesForMonth
      .filter((e) => cats.some((c) => c.id === e.categoryId))
      .reduce((s, e) => s + e.amount, 0);
    const annualTotal = cats.reduce(
      (sum, c) =>
        sum +
        c.items
          .filter((item) => item.frequency === 'annual')
          .reduce((s, item) => s + (item.annualAmount ?? 0) / 12, 0),
      0,
    );
    return entryTotal + annualTotal;
  };

  const income = sumByType('income');
  const savings = sumByType('savings');
  const expenses = sumByType('expense');
  const net = income - expenses - savings;

  const groupOrder = ['income', 'savings', 'expense'] as const;
  const typeLabel: Record<string, string> = { income: 'Income', savings: 'Savings', expense: 'Expenses' };

  return (
    <div className="max-w-4xl mx-auto p-6">
      {/* Month selector */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-slate-800">Monthly Entry</h2>
          <p className="text-slate-500 text-sm mt-1">
            Enter your income and expenses for the month
          </p>
        </div>
        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm">
          <button
            onClick={() => setMonth((m) => addMonths(m, -1))}
            className="p-1 text-slate-400 hover:text-slate-700 transition-colors rounded"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="text-sm font-semibold text-slate-700 min-w-[160px] text-center">
            {formatMonth(month)}
          </span>
          <button
            onClick={() => setMonth((m) => addMonths(m, 1))}
            className="p-1 text-slate-400 hover:text-slate-700 transition-colors rounded"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp size={15} className="text-emerald-600" />
            <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Income</span>
          </div>
          <p className="text-xl font-bold text-emerald-700">{fmt(income)}</p>
        </div>
        <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <Wallet size={15} className="text-blue-600" />
            <span className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Savings</span>
          </div>
          <p className="text-xl font-bold text-blue-700">{fmt(savings)}</p>
        </div>
        <div className="bg-red-50 border border-red-100 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingDown size={15} className="text-red-600" />
            <span className="text-xs font-semibold text-red-700 uppercase tracking-wide">Expenses</span>
          </div>
          <p className="text-xl font-bold text-red-700">{fmt(expenses)}</p>
        </div>
        <div
          className={`border rounded-xl p-4 ${
            net >= 0 ? 'bg-slate-50 border-slate-200' : 'bg-orange-50 border-orange-200'
          }`}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Net</span>
          </div>
          <p className={`text-xl font-bold ${net >= 0 ? 'text-slate-700' : 'text-orange-600'}`}>
            {fmt(net)}
          </p>
        </div>
      </div>

      {/* Type groups */}
      {groupOrder.map((type) => {
        const group = categories.filter((c) => c.type === type);
        if (group.length === 0) return null;

        const groupTotal = group.reduce((s, c) => {
          return (
            s +
            c.items.reduce((cs, item) => {
              if (item.frequency === 'annual') return cs + (item.annualAmount ?? 0) / 12;
              const entry = entries.find(
                (e) => e.categoryId === c.id && e.itemId === item.id && e.month === month,
              );
              return cs + (entry?.amount ?? 0);
            }, 0)
          );
        }, 0);

        const headerStyle = {
          income: 'text-emerald-700',
          savings: 'text-blue-700',
          expense: 'text-red-600',
        }[type];

        return (
          <div key={type} className="mb-5">
            <div className="flex items-center justify-between px-1 mb-2">
              <span className={`text-xs font-bold uppercase tracking-widest ${headerStyle}`}>
                {typeLabel[type]}
              </span>
              <span className={`text-sm font-bold tabular-nums ${headerStyle}`}>
                {fmt(groupTotal)}
              </span>
            </div>

            {group.map((cat) => (
              <CategorySection
                key={cat.id}
                category={cat}
                allCategories={categories}
                entries={entries}
                month={month}
                onSetEntry={onSetEntry}
                onDeleteEntry={onDeleteEntry}
                onAddItem={onAddItem}
                onUpdateItem={onUpdateItem}
                onDeleteItem={onDeleteItem}
                onMoveItem={onMoveItem}
              />
            ))}
          </div>
        );
      })}

      <p className="text-xs text-slate-400 text-center mt-2 pb-4">
        Click any monthly amount to edit &middot; Annual items show monthly portion automatically &middot; Hover a row to edit or delete
      </p>
    </div>
  );
}
