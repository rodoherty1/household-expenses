import { useState } from 'react';
import { Plus, Pencil, Trash2, GripVertical, X, Check, RefreshCw, Repeat } from 'lucide-react';
import type { Category, CategoryType } from '../../types';

interface Props {
  categories: Category[];
  onAdd: (cat: Omit<Category, 'id' | 'order'>) => void;
  onUpdate: (id: string, updates: Partial<Omit<Category, 'id'>>) => void;
  onDelete: (id: string) => void;
}

const TYPE_LABELS: Record<CategoryType, string> = {
  income: 'Income',
  expense: 'Expense',
  savings: 'Savings',
};

const TYPE_COLORS: Record<CategoryType, string> = {
  income: 'bg-emerald-100 text-emerald-700',
  expense: 'bg-red-100 text-red-700',
  savings: 'bg-blue-100 text-blue-700',
};

const PALETTE = [
  '#22c55e', '#3b82f6', '#ef4444', '#f97316', '#8b5cf6',
  '#06b6d4', '#ec4899', '#eab308', '#14b8a6', '#f43f5e',
  '#94a3b8', '#a16207', '#7c3aed', '#0891b2', '#be123c',
];

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={`w-6 h-6 rounded-full border-2 transition-transform ${
            value === c ? 'border-slate-700 scale-110' : 'border-transparent'
          }`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}

interface FormState {
  name: string;
  type: CategoryType;
  color: string;
  description: string;
  recurring: boolean;
}

const EMPTY_FORM: FormState = {
  name: '', type: 'expense', color: '#ef4444', description: '', recurring: true,
};

export default function CategoryManager({ categories, onAdd, onUpdate, onDelete }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (cat: Category) => {
    setEditingId(cat.id);
    setForm({
      name: cat.name,
      type: cat.type,
      color: cat.color,
      description: cat.description ?? '',
      recurring: cat.recurring,
    });
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (editingId) {
      onUpdate(editingId, {
        name: form.name.trim(),
        type: form.type,
        color: form.color,
        description: form.description,
        recurring: form.recurring,
      });
    } else {
      onAdd({
        name: form.name.trim(),
        type: form.type,
        color: form.color,
        description: form.description,
        recurring: form.recurring,
        items: [],
      });
    }
    setShowForm(false);
    setEditingId(null);
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-semibold text-slate-800">Categories</h2>
          <p className="text-slate-500 text-sm mt-1">Manage your income and expense categories</p>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm font-medium"
        >
          <Plus size={16} />
          Add Category
        </button>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6 shadow-sm">
          <h3 className="text-lg font-medium text-slate-800 mb-4">
            {editingId ? 'Edit Category' : 'New Category'}
          </h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  placeholder="e.g. Monthly Savings"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Type *</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as CategoryType }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                  <option value="savings">Savings</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                placeholder="Optional description"
              />
            </div>

            {/* Recurring toggle */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Monthly behaviour
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, recurring: true }))}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
                    form.recurring
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 font-medium'
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <Repeat size={14} />
                  Recurring
                  {form.recurring && <Check size={13} className="text-emerald-600" />}
                </button>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, recurring: false }))}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
                    !form.recurring
                      ? 'bg-amber-50 border-amber-300 text-amber-700 font-medium'
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <RefreshCw size={14} />
                  Ad-hoc
                  {!form.recurring && <Check size={13} className="text-amber-600" />}
                </button>
              </div>
              <p className="text-xs text-slate-400 mt-1.5">
                {form.recurring
                  ? 'Items always appear every month (e.g. salaries, fixed bills).'
                  : 'Items only appear in months where you record a value (e.g. one-off costs, holidays).'}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Colour</label>
              <ColorPicker value={form.color} onChange={(c) => setForm((f) => ({ ...f, color: c }))} />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm font-medium"
              >
                <Check size={16} />
                {editingId ? 'Save Changes' : 'Add Category'}
              </button>
              <button
                type="button"
                onClick={() => { setShowForm(false); setEditingId(null); }}
                className="flex items-center gap-2 px-4 py-2 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-sm"
              >
                <X size={16} />
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category list grouped by type */}
      {(['income', 'savings', 'expense'] as CategoryType[]).map((type) => {
        const group = categories.filter((c) => c.type === type);
        if (group.length === 0) return null;
        return (
          <div key={type} className="mb-6">
            <h3 className={`text-xs font-semibold uppercase tracking-wide px-1 mb-2 ${
              type === 'income' ? 'text-emerald-600' : type === 'savings' ? 'text-blue-600' : 'text-red-600'
            }`}>
              {TYPE_LABELS[type]}
            </h3>
            <div className="space-y-2">
              {group.map((cat) => (
                <div
                  key={cat.id}
                  className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3 group hover:border-slate-300 transition-colors"
                >
                  <GripVertical size={16} className="text-slate-300 shrink-0" />
                  <div
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-slate-800">{cat.name}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TYPE_COLORS[cat.type]}`}>
                        {TYPE_LABELS[cat.type]}
                      </span>
                      {/* Recurring badge */}
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex items-center gap-1 ${
                        cat.recurring
                          ? 'bg-slate-100 text-slate-500'
                          : 'bg-amber-50 text-amber-600'
                      }`}>
                        {cat.recurring ? <Repeat size={10} /> : <RefreshCw size={10} />}
                        {cat.recurring ? 'Recurring' : 'Ad-hoc'}
                      </span>
                      {/* Item count badge */}
                      {cat.items.length > 0 && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-medium">
                          {cat.items.length} item{cat.items.length !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    {cat.description && (
                      <p className="text-xs text-slate-400 mt-0.5 truncate">{cat.description}</p>
                    )}
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => openEdit(cat)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                      title="Edit"
                    >
                      <Pencil size={14} />
                    </button>
                    {deleteConfirm === cat.id ? (
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-red-600 font-medium">Delete?</span>
                        <button
                          onClick={() => { onDelete(cat.id); setDeleteConfirm(null); }}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Check size={14} />
                        </button>
                        <button
                          onClick={() => setDeleteConfirm(null)}
                          className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setDeleteConfirm(cat.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
