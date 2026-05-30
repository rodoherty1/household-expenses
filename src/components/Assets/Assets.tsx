import { useState, useRef, useEffect } from 'react';
import {
  Landmark, Plus, Pencil, Trash2, Check, X, Link, Unlink,
} from 'lucide-react';
import type { Asset, Goal, Category, Entry } from '../../types';
import { computeAvgMonthlyNet, projectGoal } from '../../hooks/useStore';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Props {
  assets: Asset[];
  goals: Goal[];
  categories: Category[];
  entries: Entry[];
  onAdd: (asset: Omit<Asset, 'id'>) => void;
  onUpdate: (id: string, updates: Partial<Omit<Asset, 'id'>>) => void;
  onDelete: (id: string) => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number) {
  return '€' + n.toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtCompact(n: number) {
  return '€' + n.toLocaleString('en-IE', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

// ── Asset form ────────────────────────────────────────────────────────────────

interface AssetFormState {
  name: string;
  value: string;
  note: string;
  goalId: string; // '' means unlinked
}

interface AssetFormProps {
  initial?: AssetFormState;
  goals: Goal[];
  onSave: (data: AssetFormState) => void;
  onCancel: () => void;
  title: string;
}

const EMPTY_ASSET_FORM: AssetFormState = { name: '', value: '', note: '', goalId: '' };

function AssetForm({ initial, goals, onSave, onCancel, title }: AssetFormProps) {
  const [form, setForm] = useState<AssetFormState>(initial ?? EMPTY_ASSET_FORM);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => { nameRef.current?.focus(); }, []);

  const set = (field: keyof AssetFormState, value: string) =>
    setForm((f) => ({ ...f, [field]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.value) return;
    onSave(form);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm"
    >
      <h4 className="text-sm font-semibold text-slate-700 mb-4">{title}</h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Asset name *</label>
          <input
            ref={nameRef}
            type="text"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="e.g. Savings account, Stocks"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            required
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Current value (€) *</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">€</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.value}
              onChange={(e) => set('value', e.target.value)}
              placeholder="0.00"
              className="w-full border border-slate-300 rounded-lg pl-7 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              required
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Link to goal</label>
          <select
            value={form.goalId}
            onChange={(e) => set('goalId', e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
          >
            <option value="">No specific goal (general)</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Note</label>
          <input
            type="text"
            value={form.note}
            onChange={(e) => set('note', e.target.value)}
            placeholder="Optional note"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm font-medium"
        >
          <Check size={15} />
          Save Asset
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-2 px-4 py-2 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-sm"
        >
          <X size={15} />
          Cancel
        </button>
      </div>
    </form>
  );
}

// ── Main Assets view ──────────────────────────────────────────────────────────

export default function Assets({ assets, goals, categories, entries, onAdd, onUpdate, onDelete }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const goalById = Object.fromEntries(goals.map((g) => [g.id, g]));

  const unlinkedAssets = assets.filter((a) => !a.goalId);
  const unlinkedTotal = unlinkedAssets.reduce((s, a) => s + a.value, 0);
  const totalValue = assets.reduce((s, a) => s + a.value, 0);

  // Compute projections for the "General available funds" coverage hints
  const avgMonthlyNet = computeAvgMonthlyNet(entries, categories, 3);
  const projections = goals.map((g) => projectGoal(g, avgMonthlyNet, assets));

  const handleAdd = (form: AssetFormState) => {
    onAdd({
      name: form.name.trim(),
      value: parseFloat(form.value) || 0,
      note: form.note.trim() || undefined,
      goalId: form.goalId || undefined,
      updatedAt: currentMonthKey(),
    });
    setShowForm(false);
  };

  const handleEdit = (form: AssetFormState) => {
    if (!editingId) return;
    onUpdate(editingId, {
      name: form.name.trim(),
      value: parseFloat(form.value) || 0,
      note: form.note.trim() || undefined,
      goalId: form.goalId || undefined,
      updatedAt: currentMonthKey(),
    });
    setEditingId(null);
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      {/* Page header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-slate-800">Assets</h2>
          <p className="text-slate-500 text-sm mt-1">
            Track savings, investments and other assets. Link them to goals to count toward progress.
          </p>
        </div>
        <button
          onClick={() => { setShowForm(true); setEditingId(null); }}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm font-medium"
        >
          <Plus size={16} />
          Add Asset
        </button>
      </div>

      {/* Summary strip — only when there are assets */}
      {assets.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Total value</p>
            <p className="text-xl font-bold text-slate-700">{fmtCompact(totalValue)}</p>
            <p className="text-xs text-slate-400 mt-1">across {assets.length} asset{assets.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
            <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wide mb-1">Linked to goals</p>
            <p className="text-xl font-bold text-indigo-700">
              {fmtCompact(totalValue - unlinkedTotal)}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {assets.filter((a) => a.goalId).length} asset{assets.filter((a) => a.goalId).length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Unlinked / general</p>
            <p className="text-xl font-bold text-slate-700">{fmtCompact(unlinkedTotal)}</p>
            <p className="text-xs text-slate-400 mt-1">
              {unlinkedAssets.length} unlinked
            </p>
          </div>
        </div>
      )}

      {/* Add form */}
      {showForm && (
        <div className="mb-4">
          <AssetForm
            goals={goals}
            title="New Asset"
            onSave={handleAdd}
            onCancel={() => setShowForm(false)}
          />
        </div>
      )}

      {/* Empty state */}
      {assets.length === 0 && !showForm && (
        <div className="text-center py-20 text-slate-400">
          <Landmark size={48} className="mx-auto mb-4 opacity-30" />
          <p className="text-lg font-medium text-slate-500">No assets yet</p>
          <p className="text-sm mt-1 max-w-sm mx-auto">
            Add savings accounts, investments, or other assets. Link them to goals to count their value
            toward goal progress.
          </p>
          <button
            onClick={() => setShowForm(true)}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors text-sm font-medium"
          >
            <Plus size={16} />
            Add your first asset
          </button>
        </div>
      )}

      {/* Asset rows */}
      {assets.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm mb-4">
          {assets.map((asset) => {
            const linkedGoal = asset.goalId ? goalById[asset.goalId] : null;
            return (
              <div key={asset.id}>
                {editingId === asset.id ? (
                  <div className="p-4 bg-slate-50 border-b border-slate-100">
                    <AssetForm
                      goals={goals}
                      title={`Edit — ${asset.name}`}
                      initial={{
                        name: asset.name,
                        value: String(asset.value),
                        note: asset.note ?? '',
                        goalId: asset.goalId ?? '',
                      }}
                      onSave={handleEdit}
                      onCancel={() => setEditingId(null)}
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 last:border-b-0 hover:bg-slate-50 transition-colors group">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-slate-800">{asset.name}</span>
                        {linkedGoal ? (
                          <span
                            className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium"
                            style={{
                              color: linkedGoal.color,
                              borderColor: linkedGoal.color + '40',
                              backgroundColor: linkedGoal.color + '10',
                            }}
                          >
                            <Link size={10} />
                            {linkedGoal.name}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs text-slate-400 bg-slate-100 border border-slate-200 rounded-full px-2 py-0.5">
                            <Unlink size={10} />
                            General
                          </span>
                        )}
                      </div>
                      {asset.note && (
                        <p className="text-xs text-slate-400 mt-0.5 truncate">{asset.note}</p>
                      )}
                    </div>

                    <span className="text-sm font-bold text-slate-800 tabular-nums shrink-0">
                      {fmt(asset.value)}
                    </span>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={() => setEditingId(asset.id)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                        title="Edit asset"
                      >
                        <Pencil size={13} />
                      </button>
                      {deleteConfirmId === asset.id ? (
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-red-500 font-medium">Delete?</span>
                          <button
                            onClick={() => { onDelete(asset.id); setDeleteConfirmId(null); }}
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
                          onClick={() => setDeleteConfirmId(asset.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete asset"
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
        </div>
      )}

      {/* General available funds card */}
      {unlinkedTotal > 0 && (
        <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <Unlink size={16} className="text-indigo-500" />
            <h4 className="text-sm font-semibold text-indigo-800">General available funds</h4>
            <span className="text-lg font-bold text-indigo-700 ml-auto tabular-nums">
              {fmt(unlinkedTotal)}
            </span>
          </div>
          <p className="text-xs text-indigo-600 mb-3">
            {unlinkedAssets.length} unlinked asset{unlinkedAssets.length !== 1 ? 's' : ''} —
            not counted toward any individual goal's progress bar.
          </p>
          {/* Show which goals this could help fund */}
          {projections.filter((p) => p.remaining > 0).length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-indigo-700 mb-1">Could help fund:</p>
              {projections
                .filter((p) => p.remaining > 0)
                .slice(0, 5)
                .map((p) => {
                  const coverage = Math.min(100, Math.round((unlinkedTotal / p.remaining) * 100));
                  const canFullyFund = unlinkedTotal >= p.remaining;
                  return (
                    <div key={p.goal.id} className="flex items-center gap-2 text-xs">
                      <div
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: p.goal.color }}
                      />
                      <span className="text-indigo-700 flex-1 truncate">{p.goal.name}</span>
                      <span className={`font-semibold shrink-0 ${canFullyFund ? 'text-emerald-600' : 'text-indigo-600'}`}>
                        {canFullyFund
                          ? `covers full ${fmtCompact(p.remaining)} needed`
                          : `covers ${coverage}% of ${fmtCompact(p.remaining)} needed`}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-slate-400 text-center mt-6">
        Assets linked to a specific goal count toward that goal's progress bar.
        Unlinked assets are shown as general available funds — they don't inflate any individual goal.
      </p>
    </div>
  );
}
