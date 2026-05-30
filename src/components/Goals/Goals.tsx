import { useState, useRef, useEffect } from 'react';
import {
  Target, Plus, Pencil, Trash2, Check, X,
  TrendingUp, AlertTriangle, XCircle, Trophy, Clock,
  ChevronDown, ChevronUp, Info, GripVertical,
} from 'lucide-react';
import type { Asset, Goal, GoalProjection, GoalStatus, Category, Entry } from '../../types';
import { computeAvgMonthlyNet, projectGoal } from '../../hooks/useStore';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Props {
  goals: Goal[];
  categories: Category[];
  entries: Entry[];
  assets: Asset[];
  onAdd: (goal: Omit<Goal, 'id' | 'createdAt' | 'order'>) => void;
  onUpdate: (id: string, updates: Partial<Omit<Goal, 'id' | 'createdAt'>>) => void;
  onDelete: (id: string) => void;
  onReorder: (goals: Goal[]) => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number) {
  return '€' + n.toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtCompact(n: number) {
  return '€' + n.toLocaleString('en-IE', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function formatMonthLabel(m: string) {
  const [y, mo] = m.split('-');
  return new Date(Number(y), Number(mo) - 1).toLocaleString('default', {
    month: 'long', year: 'numeric',
  });
}

// Build a list of YYYY-MM options for the next 3 years
function futureMonthOptions(): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 1; i <= 36; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = formatMonthLabel(value);
    options.push({ value, label });
  }
  return options;
}

// ── Status badge ──────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<GoalStatus, {
  label: string;
  icon: React.ReactNode;
  badgeCls: string;
  barCls: string;
}> = {
  'on-track': {
    label: 'On Track',
    icon: <TrendingUp size={13} />,
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barCls: 'bg-emerald-500',
  },
  'at-risk': {
    label: 'At Risk',
    icon: <AlertTriangle size={13} />,
    badgeCls: 'bg-amber-50 text-amber-700 border-amber-200',
    barCls: 'bg-amber-400',
  },
  'not-achievable': {
    label: 'Not Achievable',
    icon: <XCircle size={13} />,
    badgeCls: 'bg-red-50 text-red-600 border-red-200',
    barCls: 'bg-red-400',
  },
  'overdue': {
    label: 'Overdue',
    icon: <Clock size={13} />,
    badgeCls: 'bg-slate-100 text-slate-500 border-slate-200',
    barCls: 'bg-slate-400',
  },
  'achieved': {
    label: 'Achieved!',
    icon: <Trophy size={13} />,
    badgeCls: 'bg-violet-50 text-violet-700 border-violet-200',
    barCls: 'bg-violet-500',
  },
};

function StatusBadge({ status }: { status: GoalStatus }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <span className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full border ${cfg.badgeCls}`}>
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

// ── Colour palette ────────────────────────────────────────────────────────────

const PALETTE = [
  '#22c55e', '#3b82f6', '#f97316', '#8b5cf6',
  '#ec4899', '#eab308', '#14b8a6', '#f43f5e',
  '#06b6d4', '#a16207', '#6366f1', '#be123c',
];

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
            value === c ? 'border-slate-700 scale-110' : 'border-transparent'
          }`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}

// ── Goal form ─────────────────────────────────────────────────────────────────

interface FormState {
  name: string;
  description: string;
  targetAmount: string;
  targetDate: string;
  amountSaved: string;
  color: string;
}

const defaultTargetDate = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const EMPTY_FORM: FormState = {
  name: '',
  description: '',
  targetAmount: '',
  targetDate: defaultTargetDate(),
  amountSaved: '0',
  color: '#6366f1',
};

interface GoalFormProps {
  initial?: FormState;
  onSave: (data: FormState) => void;
  onCancel: () => void;
  title: string;
}

function GoalForm({ initial, onSave, onCancel, title }: GoalFormProps) {
  const [form, setForm] = useState<FormState>(initial ?? EMPTY_FORM);
  const nameRef = useRef<HTMLInputElement>(null);
  const monthOptions = futureMonthOptions();

  useEffect(() => { nameRef.current?.focus(); }, []);

  const set = (field: keyof FormState, value: string) =>
    setForm((f) => ({ ...f, [field]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.targetAmount || !form.targetDate) return;
    onSave(form);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-6">
      <h3 className="text-lg font-semibold text-slate-800 mb-5">{title}</h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">Goal name *</label>
          <input
            ref={nameRef}
            type="text"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="e.g. Family Cruise, Living Room Renovation"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            required
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="Optional — add any notes here"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Target amount (€) *</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">€</span>
            <input
              type="number"
              min="1"
              step="1"
              value={form.targetAmount}
              onChange={(e) => set('targetAmount', e.target.value)}
              placeholder="0"
              className="w-full border border-slate-300 rounded-lg pl-7 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Already saved (€)</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">€</span>
            <input
              type="number"
              min="0"
              step="1"
              value={form.amountSaved}
              onChange={(e) => set('amountSaved', e.target.value)}
              placeholder="0"
              className="w-full border border-slate-300 rounded-lg pl-7 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Target date *</label>
          <select
            value={form.targetDate}
            onChange={(e) => set('targetDate', e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            required
          >
            {monthOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-5">
        <label className="block text-sm font-medium text-slate-700 mb-2">Colour</label>
        <ColorPicker value={form.color} onChange={(c) => set('color', c)} />
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm font-medium"
        >
          <Check size={16} />
          Save Goal
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-2 px-4 py-2 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-sm"
        >
          <X size={16} />
          Cancel
        </button>
      </div>
    </form>
  );
}

// ── Goal card ─────────────────────────────────────────────────────────────────

interface GoalCardProps {
  projection: GoalProjection;
  onEdit: () => void;
  onDelete: () => void;
  dragHandle?: React.ReactNode;
}

function GoalCard({ projection, onEdit, onDelete, dragHandle }: GoalCardProps) {
  const {
    goal,
    linkedAssetTotal,
    effectiveSaved,
    remaining,
    monthsLeft,
    monthlyRequired,
    avgMonthlyNet,
    status,
  } = projection;
  const [showDelete, setShowDelete] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const cfg = STATUS_CONFIG[status];
  const pct = Math.min(100, goal.targetAmount > 0
    ? Math.round((effectiveSaved / goal.targetAmount) * 100)
    : 0);

  const hasHistory = avgMonthlyNet > 0;
  const hasLinkedAssets = linkedAssetTotal > 0;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
      {/* Card header */}
      <div
        className="flex items-center gap-3 px-5 py-4 cursor-pointer select-none"
        style={{ borderLeft: `4px solid ${goal.color}` }}
        onClick={() => setExpanded((v) => !v)}
      >
        {dragHandle}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base font-semibold text-slate-800">{goal.name}</span>
            <StatusBadge status={status} />
          </div>
          {goal.description && (
            <p className="text-xs text-slate-400 mt-0.5 truncate">{goal.description}</p>
          )}
        </div>

        {/* Quick stats */}
        <div className="hidden sm:flex items-center gap-6 shrink-0 text-right">
          <div>
            <p className="text-xs text-slate-400">Target</p>
            <p className="text-sm font-bold text-slate-700">{fmtCompact(goal.targetAmount)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Effective saved</p>
            <p className="text-sm font-bold" style={{ color: goal.color }}>{fmtCompact(effectiveSaved)}</p>
            {hasLinkedAssets && (
              <p className="text-xs text-slate-400">
                {fmtCompact(goal.amountSaved)} + {fmtCompact(linkedAssetTotal)} assets
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-slate-400">By</p>
            <p className="text-sm font-bold text-slate-700">{formatMonthLabel(goal.targetDate)}</p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={onEdit}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            title="Edit goal"
          >
            <Pencil size={14} />
          </button>
          {showDelete ? (
            <div className="flex items-center gap-1">
              <span className="text-xs text-red-500 font-medium">Delete?</span>
              <button
                onClick={onDelete}
                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
              >
                <Check size={14} />
              </button>
              <button
                onClick={() => setShowDelete(false)}
                className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowDelete(true)}
              className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              title="Delete goal"
            >
              <Trash2 size={14} />
            </button>
          )}
          <span className="text-slate-300 ml-1">
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </span>
        </div>
      </div>

      {/* Progress bar (always visible) */}
      <div className="px-5 pb-1">
        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${cfg.barCls}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex justify-between text-xs text-slate-400 mt-1">
          <span>{pct}% funded</span>
          <span>
            {fmtCompact(effectiveSaved)} of {fmtCompact(goal.targetAmount)}
            {hasLinkedAssets && (
              <span className="ml-1 text-indigo-400">
                (incl. {fmtCompact(linkedAssetTotal)} in assets)
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="px-5 pt-3 pb-5 border-t border-slate-100 mt-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-4">
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-xs text-slate-400 mb-1">Still needed</p>
              <p className="text-lg font-bold text-slate-700">{fmtCompact(remaining)}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-xs text-slate-400 mb-1">Months left</p>
              <p className="text-lg font-bold text-slate-700">
                {monthsLeft > 0 ? monthsLeft : <span className="text-red-500">Overdue</span>}
              </p>
            </div>
            <div className={`rounded-xl p-3 ${hasHistory ? 'bg-slate-50' : 'bg-amber-50'}`}>
              <p className="text-xs text-slate-400 mb-1">Needs / month</p>
              <p className={`text-lg font-bold ${monthlyRequired === Infinity ? 'text-red-500' : 'text-slate-700'}`}>
                {monthlyRequired === Infinity || monthsLeft <= 0 ? '—' : fmtCompact(monthlyRequired)}
              </p>
            </div>
          </div>

          {/* Status explanation */}
          {status === 'at-risk' && (
            <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>
                This goal requires <strong>{fmt(monthlyRequired)}/month</strong> but your average
                net surplus is only <strong>{fmt(avgMonthlyNet)}</strong>. It may be tight — consider
                increasing the timeline or reducing other spending.
              </span>
            </div>
          )}
          {status === 'not-achievable' && hasHistory && (
            <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">
              <XCircle size={16} className="shrink-0 mt-0.5" />
              <span>
                Reaching <strong>{fmt(remaining)}</strong> in <strong>{monthsLeft} month{monthsLeft !== 1 ? 's' : ''}</strong> would
                require <strong>{fmt(monthlyRequired)}/month</strong> — significantly more than your
                current surplus of <strong>{fmt(avgMonthlyNet)}</strong>. Try extending the deadline or saving a lump sum.
              </span>
            </div>
          )}
          {status === 'achieved' && (
            <div className="flex items-start gap-2 text-sm text-violet-700 bg-violet-50 border border-violet-100 rounded-xl px-4 py-3">
              <Trophy size={16} className="shrink-0 mt-0.5" />
              <span>Goal fully funded — well done!</span>
            </div>
          )}
          {status === 'overdue' && (
            <div className="flex items-start gap-2 text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
              <Clock size={16} className="shrink-0 mt-0.5" />
              <span>
                The target date has passed with <strong>{fmt(remaining)}</strong> still outstanding.
                Consider updating the target date.
              </span>
            </div>
          )}
          {!hasHistory && status !== 'achieved' && (
            <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
              <Info size={16} className="shrink-0 mt-0.5" />
              <span>
                No monthly income/expense data found yet. Add entries in <strong>Monthly Entry</strong> to
                enable projection calculations.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main Goals view ───────────────────────────────────────────────────────────

export default function Goals({
  goals,
  categories,
  entries,
  assets,
  onAdd,
  onUpdate,
  onDelete,
  onReorder,
}: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingForm, setEditingForm] = useState<FormState | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  const avgMonthlyNet = computeAvgMonthlyNet(entries, categories, 3);

  // Goals arrive pre-sorted by order from the store — do NOT re-sort here
  const projections: GoalProjection[] = goals.map((g) => projectGoal(g, avgMonthlyNet, assets));

  // Portfolio over-commitment warning
  const activeProjections = projections.filter(
    (p) => p.status !== 'achieved' && p.status !== 'overdue' && p.monthsLeft > 0 && p.monthlyRequired !== Infinity,
  );
  const totalMonthlyRequired = activeProjections.reduce((s, p) => s + p.monthlyRequired, 0);
  const isOverCommitted = avgMonthlyNet > 0 && activeProjections.length > 1 && totalMonthlyRequired > avgMonthlyNet;
  const monthlyShortfall = totalMonthlyRequired - avgMonthlyNet;

  // Drag handlers
  const handleDrop = (targetIdx: number) => {
    if (dragIdx !== null && dragIdx !== targetIdx) {
      const reordered = projections.map((p) => p.goal);
      const [moved] = reordered.splice(dragIdx, 1);
      reordered.splice(targetIdx, 0, moved);
      onReorder(reordered);
    }
    setDragIdx(null);
    setOverIdx(null);
  };

  // Summary stats
  const totalRemaining = projections.reduce((s, p) => s + p.remaining, 0);
  const countByStatus = projections.reduce<Record<GoalStatus, number>>(
    (acc, p) => { acc[p.status] = (acc[p.status] ?? 0) + 1; return acc; },
    {} as Record<GoalStatus, number>
  );

  const handleAdd = (form: FormState) => {
    onAdd({
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      targetAmount: parseFloat(form.targetAmount) || 0,
      targetDate: form.targetDate,
      amountSaved: parseFloat(form.amountSaved) || 0,
      color: form.color,
    });
    setShowForm(false);
  };

  const handleEdit = (goal: Goal) => {
    setEditingId(goal.id);
    setEditingForm({
      name: goal.name,
      description: goal.description ?? '',
      targetAmount: String(goal.targetAmount),
      targetDate: goal.targetDate,
      amountSaved: String(goal.amountSaved),
      color: goal.color,
    });
  };

  const handleEditSave = (form: FormState) => {
    if (!editingId) return;
    onUpdate(editingId, {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      targetAmount: parseFloat(form.targetAmount) || 0,
      targetDate: form.targetDate,
      amountSaved: parseFloat(form.amountSaved) || 0,
      color: form.color,
    });
    setEditingId(null);
    setEditingForm(null);
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      {/* Page header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-slate-800">Goals</h2>
          <p className="text-slate-500 text-sm mt-1">
            Track future purchases and financial targets against your monthly surplus
          </p>
        </div>
        <button
          onClick={() => { setShowForm(true); setEditingId(null); }}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm font-medium"
        >
          <Plus size={16} />
          Add Goal
        </button>
      </div>

      {/* Add form */}
      {showForm && (
        <GoalForm
          title="New Goal"
          onSave={handleAdd}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* Summary strip — only when there are goals */}
      {goals.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Total still needed</p>
            <p className="text-xl font-bold text-slate-700">{fmtCompact(totalRemaining)}</p>
            <p className="text-xs text-slate-400 mt-1">across {goals.length} goal{goals.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4">
            <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wide mb-1">Avg net / month</p>
            <p className={`text-xl font-bold ${avgMonthlyNet > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
              {avgMonthlyNet > 0 ? fmtCompact(avgMonthlyNet) : 'No data'}
            </p>
            <p className="text-xs text-slate-400 mt-1">from last 3 months</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wide mb-1">On Track</p>
            <p className="text-xl font-bold text-emerald-600">
              {(countByStatus['on-track'] ?? 0) + (countByStatus['achieved'] ?? 0)}
            </p>
            {(countByStatus['achieved'] ?? 0) > 0 && (
              <p className="text-xs text-violet-500 mt-1">{countByStatus['achieved']} achieved!</p>
            )}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-semibold text-amber-600 uppercase tracking-wide mb-1">Needs Attention</p>
            <p className="text-xl font-bold text-amber-600">
              {(countByStatus['at-risk'] ?? 0) + (countByStatus['not-achievable'] ?? 0) + (countByStatus['overdue'] ?? 0)}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {[
                countByStatus['at-risk'] ? `${countByStatus['at-risk']} at risk` : '',
                countByStatus['not-achievable'] ? `${countByStatus['not-achievable']} not achievable` : '',
                countByStatus['overdue'] ? `${countByStatus['overdue']} overdue` : '',
              ].filter(Boolean).join(', ') || 'All clear'}
            </p>
          </div>
        </div>
      )}

      {/* Empty state */}
      {goals.length === 0 && !showForm && (
        <div className="text-center py-20 text-slate-400">
          <Target size={48} className="mx-auto mb-4 opacity-30" />
          <p className="text-lg font-medium text-slate-500">No goals yet</p>
          <p className="text-sm mt-1 max-w-sm mx-auto">
            Add a goal — like a family cruise or a home renovation — and the app will tell you
            whether you can afford it by your chosen date.
          </p>
          <button
            onClick={() => setShowForm(true)}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors text-sm font-medium"
          >
            <Plus size={16} />
            Add your first goal
          </button>
        </div>
      )}

      {/* Portfolio over-commitment warning — only shown when goals collectively exceed surplus */}
      {isOverCommitted && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 mb-6">
          <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800">
            <p className="font-semibold mb-0.5">Goals are competing for the same surplus</p>
            <p>
              Your active goals collectively need <strong>{fmt(totalMonthlyRequired)}/month</strong> but
              your average net surplus is <strong>{fmt(avgMonthlyNet)}/month</strong> — a shortfall
              of <strong>{fmt(monthlyShortfall)}/month</strong>. Not all goals can be funded
              simultaneously at their current timelines. Consider extending some deadlines or
              increasing your monthly surplus.
            </p>
          </div>
        </div>
      )}

      {/* Goal cards */}
      <div className="space-y-4">
        {projections.map((proj, i) => (
          <div
            key={proj.goal.id}
            draggable={editingId === null}
            onDragStart={(e) => {
              setDragIdx(i);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (overIdx !== i) setOverIdx(i);
            }}
            onDrop={(e) => { e.preventDefault(); handleDrop(i); }}
            onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
            className={`transition-opacity ${dragIdx === i ? 'opacity-40' : 'opacity-100'} ${
              overIdx === i && dragIdx !== i ? 'ring-2 ring-indigo-400 rounded-xl' : ''
            }`}
          >
            {editingId === proj.goal.id && editingForm ? (
              <GoalForm
                key={proj.goal.id}
                title={`Edit — ${proj.goal.name}`}
                initial={editingForm}
                onSave={handleEditSave}
                onCancel={() => { setEditingId(null); setEditingForm(null); }}
              />
            ) : (
              <GoalCard
                key={proj.goal.id}
                projection={proj}
                onEdit={() => handleEdit(proj.goal)}
                onDelete={() => onDelete(proj.goal.id)}
                dragHandle={
                  editingId === null ? (
                    <div
                      className="text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing shrink-0 pr-1 transition-colors"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <GripVertical size={16} />
                    </div>
                  ) : undefined
                }
              />
            )}
          </div>
        ))}
      </div>

      {goals.length > 0 && (
        <p className="text-xs text-slate-400 text-center mt-6">
          Projections use your average monthly net surplus (income − expenses − savings) from the last 3 months with data.
          At Risk = needs up to 1.5× your current surplus. Not Achievable = needs more than 1.5×.
        </p>
      )}
    </div>
  );
}
