import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, Cell, PieChart, Pie,
} from 'recharts';
import { useState } from 'react';
import type { Asset, Category, Entry, Goal } from '../../types';
import { TrendingUp, TrendingDown, Wallet, PiggyBank, Target, ArrowRight } from 'lucide-react';
import { projectGoal } from '../../hooks/useStore';

interface Props {
  categories: Category[];
  entries: Entry[];
  goals: Goal[];
  assets: Asset[];
  onNavigateGoals: () => void;
}

function fmt(n: number) {
  return '€' + n.toLocaleString('en-IE', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function fmtFull(n: number) {
  return '€' + n.toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getLastNMonths(n: number): string[] {
  const months: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

function formatMonthShort(m: string) {
  const [y, mo] = m.split('-');
  return new Date(Number(y), Number(mo) - 1).toLocaleString('default', { month: 'short', year: '2-digit' });
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-sm">
      <p className="font-semibold text-slate-700 mb-2">{label}</p>
      {payload.map((p: any) => (
        <div key={p.name} className="flex justify-between gap-4">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="font-medium">{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  );
};

export default function Dashboard({ categories, entries, goals, assets, onNavigateGoals }: Props) {
  const months = getLastNMonths(12);
  const [splitUnassigned, setSplitUnassigned] = useState(true);

  const catById = Object.fromEntries(categories.map((c) => [c.id, c]));

  // Compute fixed monthly contribution from annual items per category type
  const annualContrib = { income: 0, expense: 0, savings: 0 };
  for (const cat of categories) {
    for (const item of cat.items) {
      if (item.frequency === 'annual' && item.annualAmount) {
        const monthly = item.annualAmount / 12;
        if (cat.type === 'income') annualContrib.income += monthly;
        else if (cat.type === 'expense') annualContrib.expense += monthly;
        else if (cat.type === 'savings') annualContrib.savings += monthly;
      }
    }
  }

  // Build monthly summary rows (entries + annual item contributions)
  const monthlySummary = months.map((m) => {
    const monthEntries = entries.filter((e) => e.month === m);
    const income =
      monthEntries
        .filter((e) => catById[e.categoryId]?.type === 'income')
        .reduce((s, e) => s + e.amount, 0) + annualContrib.income;
    const savings =
      monthEntries
        .filter((e) => catById[e.categoryId]?.type === 'savings')
        .reduce((s, e) => s + e.amount, 0) + annualContrib.savings;
    const expenses =
      monthEntries
        .filter((e) => catById[e.categoryId]?.type === 'expense')
        .reduce((s, e) => s + e.amount, 0) + annualContrib.expense;
    const net = income - expenses - savings;
    return { month: m, label: formatMonthShort(m), income, savings, expenses, net };
  });

  // Running savings total (cumulative)
  let runningNet = 0;
  const cumulativeData = monthlySummary.map((row) => {
    runningNet += row.net;
    return { ...row, cumulative: runningNet };
  });

  // Expense breakdown for latest month with data
  const latestWithData = [...monthlySummary].reverse().find((m) => m.expenses > 0 || m.income > 0);
  const latestMonth = latestWithData?.month ?? months[months.length - 1];

  // Sum ALL item-level entries + annual item contributions for each expense category
  const expenseBreakdown = categories
    .filter((c) => c.type === 'expense')
    .map((c) => {
      const entryTotal = entries
        .filter((e) => e.categoryId === c.id && e.month === latestMonth)
        .reduce((s, e) => s + e.amount, 0);
      const annualTotal = c.items
        .filter((item) => item.frequency === 'annual')
        .reduce((s, item) => s + (item.annualAmount ?? 0) / 12, 0);
      return { name: c.name, value: entryTotal + annualTotal, color: c.color };
    })
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);

  // Per-person breakdown: income vs attributed costs, split by category type.
  // Includes both entry-based monthly amounts AND annual item monthly portions.
  interface PersonStats { income: number; expenses: number; savings: number; }
  const personStatsMap: Record<string, PersonStats> = {};
  const ensurePerson = (name: string) => {
    if (!personStatsMap[name]) personStatsMap[name] = { income: 0, expenses: 0, savings: 0 };
    return personStatsMap[name];
  };
  for (const cat of categories) {
    for (const item of cat.items) {
      if (!item.person) continue;
      let amount = 0;
      if (item.frequency === 'annual') {
        amount = (item.annualAmount ?? 0) / 12;
      } else {
        const entry = entries.find(
          (e) => e.categoryId === cat.id && e.itemId === item.id && e.month === latestMonth
        );
        amount = entry?.amount ?? 0;
      }
      if (amount === 0) continue;
      const stats = ensurePerson(item.person);
      if (cat.type === 'income') stats.income += amount;
      else if (cat.type === 'expense') stats.expenses += amount;
      else if (cat.type === 'savings') stats.savings += amount;
    }
  }
  const personBreakdown = Object.entries(personStatsMap)
    .map(([person, s]) => ({
      person,
      income: s.income,
      outgoings: s.expenses + s.savings,
      net: s.income - s.expenses - s.savings,
    }))
    .filter((p) => p.income > 0 || p.outgoings > 0)
    .sort((a, b) => b.income - a.income);

  // Compute unassigned expense+savings total for the split toggle
  let unassignedCosts = 0;
  for (const cat of categories) {
    if (cat.type === 'income') continue;
    for (const item of cat.items) {
      if (item.person) continue; // already counted above
      let amount = 0;
      if (item.frequency === 'annual') {
        amount = (item.annualAmount ?? 0) / 12;
      } else {
        const entry = entries.find(
          (e) => e.categoryId === cat.id && e.itemId === item.id && e.month === latestMonth
        );
        amount = entry?.amount ?? 0;
      }
      unassignedCosts += amount;
    }
  }
  const personCount = personBreakdown.length;
  const splitPerPerson = personCount > 0 ? unassignedCosts / personCount : 0;

  // KPI cards — averages over populated months (income > 0)
  const populatedMonths = monthlySummary.filter((m) => m.income > 0);
  const avgIncome = populatedMonths.length
    ? populatedMonths.reduce((s, m) => s + m.income, 0) / populatedMonths.length
    : 0;
  const avgExpenses = populatedMonths.length
    ? populatedMonths.reduce((s, m) => s + m.expenses, 0) / populatedMonths.length
    : 0;
  const avgSavings = populatedMonths.length
    ? populatedMonths.reduce((s, m) => s + m.savings, 0) / populatedMonths.length
    : 0;
  const avgNet = avgIncome - avgExpenses - avgSavings;
  const savingsRate = avgIncome > 0 ? ((avgSavings / avgIncome) * 100) : 0;

  const hasData = monthlySummary.some((m) => m.income > 0 || m.expenses > 0 || m.savings > 0);

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-semibold text-slate-800">Dashboard</h2>
        <p className="text-slate-500 text-sm mt-1">Financial overview — last 12 months</p>
      </div>

      {!hasData && (
        <div className="text-center py-20 text-slate-400">
          <PiggyBank size={48} className="mx-auto mb-4 opacity-30" />
          <p className="text-lg font-medium">No data yet</p>
          <p className="text-sm mt-1">Head to Monthly Entry and add some figures to see your dashboard.</p>
        </div>
      )}

      {hasData && (
        <>
          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp size={18} className="text-emerald-500" />
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Avg Monthly Income</span>
              </div>
              <p className="text-2xl font-bold text-emerald-600">{fmt(avgIncome)}</p>
              <p className="text-xs text-slate-400 mt-1">across {populatedMonths.length} month{populatedMonths.length !== 1 ? 's' : ''}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-2">
                <TrendingDown size={18} className="text-red-400" />
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Avg Monthly Expenses</span>
              </div>
              <p className="text-2xl font-bold text-red-500">{fmt(avgExpenses)}</p>
              <p className="text-xs text-slate-400 mt-1">excl. savings</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-2">
                <Wallet size={18} className="text-blue-400" />
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Avg Monthly Savings</span>
              </div>
              <p className="text-2xl font-bold text-blue-600">{fmt(avgSavings)}</p>
              <p className="text-xs text-slate-400 mt-1">savings rate: {savingsRate.toFixed(1)}%</p>
            </div>
            <div className={`border rounded-xl p-5 ${avgNet >= 0 ? 'bg-white border-slate-200' : 'bg-orange-50 border-orange-200'}`}>
              <div className="flex items-center gap-2 mb-2">
                <PiggyBank size={18} className={avgNet >= 0 ? 'text-slate-500' : 'text-orange-400'} />
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Avg Monthly Net</span>
              </div>
              <p className={`text-2xl font-bold ${avgNet >= 0 ? 'text-slate-700' : 'text-orange-600'}`}>{fmt(avgNet)}</p>
              <p className="text-xs text-slate-400 mt-1">{avgNet >= 0 ? 'surplus after all outgoings' : 'deficit this period'}</p>
            </div>
          </div>

          {/* Income vs Expenses Bar Chart */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6">
            <h3 className="text-base font-semibold text-slate-800 mb-4">Income vs Expenses vs Savings</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={monthlySummary} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => '€' + (v / 1000).toFixed(0) + 'k'} tick={{ fontSize: 12 }} />
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#22c55e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="savings" name="Savings" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* Net trend */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-800 mb-1">Monthly Net Balance</h3>
              <p className="text-xs text-slate-400 mb-4">Income minus expenses and savings each month</p>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={cumulativeData} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => '€' + (v / 1000).toFixed(0) + 'k'} tick={{ fontSize: 11 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="net"
                    name="Net"
                    stroke="#6366f1"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Expense Pie / latest month */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-800 mb-1">Expense Breakdown</h3>
              <p className="text-xs text-slate-400 mb-4">
                {formatMonthShort(latestMonth)} — total {fmtFull(expenseBreakdown.reduce((s, x) => s + x.value, 0))}
              </p>
              {expenseBreakdown.length === 0 ? (
                <p className="text-slate-400 text-sm text-center py-12">No expense data for this month</p>
              ) : (
                <div className="flex items-center gap-4">
                  <ResponsiveContainer width="50%" height={200}>
                    <PieChart>
                      <Pie
                        data={expenseBreakdown}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {expenseBreakdown.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => v != null ? fmtFull(Number(v)) : ''} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[200px]">
                    {expenseBreakdown.map((item) => (
                      <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="text-slate-600 truncate">{item.name}</span>
                        </div>
                        <span className="font-medium text-slate-800 shrink-0">{fmt(item.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Per-person income vs costs */}
          {personBreakdown.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6">
              {/* Widget header with toggle */}
              <div className="flex items-start justify-between gap-4 mb-1 flex-wrap">
                <h3 className="text-base font-semibold text-slate-800">Income & Costs by Person</h3>
                {unassignedCosts > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer select-none shrink-0">
                    <div
                      onClick={() => setSplitUnassigned((v) => !v)}
                      className={`relative w-9 h-5 rounded-full transition-colors ${
                        splitUnassigned ? 'bg-indigo-500' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          splitUnassigned ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </div>
                    <span className="text-xs text-slate-500">Split unassigned costs equally</span>
                  </label>
                )}
              </div>
              <p className="text-xs text-slate-400 mb-5">
                {formatMonthShort(latestMonth)} — income = earns, costs = bills/commitments attributed to each person
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {personBreakdown.map(({ person, income, outgoings }) => {
                  const adjustedOutgoings = outgoings + (splitUnassigned ? splitPerPerson : 0);
                  const adjustedNet = income - adjustedOutgoings;
                  const costsRatio = income > 0 ? Math.min(100, (adjustedOutgoings / income) * 100) : 100;
                  const barColor =
                    costsRatio > 90 ? 'bg-red-400' :
                    costsRatio > 70 ? 'bg-amber-400' :
                    'bg-emerald-400';
                  return (
                    <div key={person} className="border border-slate-200 rounded-xl p-5">
                      {/* Person header */}
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-full bg-violet-100 flex items-center justify-center text-violet-700 font-bold text-base uppercase shrink-0">
                          {person.charAt(0)}
                        </div>
                        <span className="text-base font-semibold text-slate-800">{person}</span>
                      </div>

                      {/* Stats rows */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-500">Earns</span>
                          <span className="text-sm font-bold text-emerald-600 tabular-nums">{fmtFull(income)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-500">Pays for</span>
                          <span className="text-sm font-bold text-red-500 tabular-nums">{fmtFull(adjustedOutgoings)}</span>
                        </div>

                        {/* Costs-as-%-of-income bar */}
                        {income > 0 && (
                          <div className="py-0.5">
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                                style={{ width: `${costsRatio}%` }}
                              />
                            </div>
                            <p className="text-xs text-slate-400 mt-1 text-right">
                              {Math.round(costsRatio)}% of earnings attributed to costs
                            </p>
                          </div>
                        )}

                        {/* Net */}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <span className="text-xs font-semibold text-slate-500">Net</span>
                          <span className={`text-sm font-bold tabular-nums ${adjustedNet >= 0 ? 'text-slate-700' : 'text-orange-600'}`}>
                            {adjustedNet >= 0 ? '+' : ''}{fmtFull(adjustedNet)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-slate-400 mt-4">
                {splitUnassigned && unassignedCosts > 0
                  ? `* Unassigned costs (${fmt(unassignedCosts)}/mo) split equally between ${personCount} ${personCount === 1 ? 'person' : 'people'}. Toggle off to show only directly attributed costs.`
                  : '* Shows only costs directly attributed to each person. Toggle on to split unassigned costs equally.'}
              </p>
            </div>
          )}

          {/* Goals at a glance */}
          {goals.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Target size={18} className="text-indigo-500" />
                  <h3 className="text-base font-semibold text-slate-800">Goals at a Glance</h3>
                </div>
                <button
                  onClick={onNavigateGoals}
                  className="flex items-center gap-1 text-sm text-indigo-600 hover:text-indigo-800 font-medium transition-colors"
                >
                  View all <ArrowRight size={14} />
                </button>
              </div>
              <div className="space-y-3">
                {goals
                  .slice()
                  .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
                  .map((goal) => {
                    const proj = projectGoal(goal, avgNet, assets);
                    const pct = Math.min(100, goal.targetAmount > 0
                      ? Math.round((proj.effectiveSaved / goal.targetAmount) * 100)
                      : 0);
                    const statusColors: Record<string, string> = {
                      'on-track': 'bg-emerald-500',
                      'at-risk': 'bg-amber-400',
                      'not-achievable': 'bg-red-400',
                      'overdue': 'bg-slate-400',
                      'achieved': 'bg-violet-500',
                    };
                    const statusLabels: Record<string, string> = {
                      'on-track': 'On Track',
                      'at-risk': 'At Risk',
                      'not-achievable': 'Not Achievable',
                      'overdue': 'Overdue',
                      'achieved': 'Achieved',
                    };
                    return (
                      <div key={goal.id} className="flex items-center gap-3">
                        <div
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: goal.color }}
                        />
                        <span className="text-sm text-slate-700 w-44 truncate shrink-0">{goal.name}</span>
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${statusColors[proj.status]}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-400 w-8 text-right shrink-0">{pct}%</span>
                        <span className={`text-xs font-semibold w-28 text-right shrink-0 ${
                          proj.status === 'on-track' || proj.status === 'achieved' ? 'text-emerald-600' :
                          proj.status === 'at-risk' ? 'text-amber-600' : 'text-red-500'
                        }`}>
                          {statusLabels[proj.status]}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
