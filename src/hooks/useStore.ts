import { useState, useCallback } from 'react';
import { v4 as uuid } from 'uuid';
import type { AppData, Asset, Category, CategoryItem, Entry, Goal, GoalProjection } from '../types';
import { loadData, saveData } from '../utils/storage';
import { DEFAULT_CATEGORIES } from '../utils/defaultData';

// ── Migration ─────────────────────────────────────────────────────────────────

function migrateData(raw: Partial<AppData>): AppData {
  const categories = (raw.categories ?? []).map((c) => ({
    ...c,
    items: (c.items ?? []).map((item) => ({
      ...item,
      frequency: item.frequency ?? 'monthly',
    })),
    recurring: c.recurring ?? true,
  }));
  const entries = (raw.entries ?? []).filter(
    (e) => 'itemId' in e && Boolean((e as Entry).itemId)
  );
  const goals = (raw.goals ?? []).map((g, i) => ({
    ...g,
    order: (g as Goal).order ?? i,
  }));
  const assets = raw.assets ?? [];
  return { categories, entries, goals, assets };
}

function initialData(): AppData {
  const loaded = loadData();
  if (loaded) return migrateData(loaded as Partial<AppData>);
  return { categories: DEFAULT_CATEGORIES, entries: [], goals: [], assets: [] };
}

// ── Projection engine ─────────────────────────────────────────────────────────

export function computeAvgMonthlyNet(
  entries: Entry[],
  categories: Category[],
  lookbackMonths = 3,
): number {
  const now = new Date();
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

  // Build entry-based totals per month
  const monthTotals: Record<string, { income: number; expenses: number; savings: number }> = {};
  for (const e of entries) {
    const cat = catById[e.categoryId];
    if (!cat) continue;
    if (!monthTotals[e.month]) monthTotals[e.month] = { income: 0, expenses: 0, savings: 0 };
    if (cat.type === 'income') monthTotals[e.month].income += e.amount;
    else if (cat.type === 'expense') monthTotals[e.month].expenses += e.amount;
    else if (cat.type === 'savings') monthTotals[e.month].savings += e.amount;
  }

  // Add annual item contributions to every month we found via entries
  for (const month of Object.keys(monthTotals)) {
    monthTotals[month].income += annualContrib.income;
    monthTotals[month].expenses += annualContrib.expense;
    monthTotals[month].savings += annualContrib.savings;
  }

  // Only consider months up to (and including) the current month with income > 0
  const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const relevantMonths = Object.entries(monthTotals)
    .filter(([m]) => m <= currentKey && monthTotals[m].income > 0)
    .sort(([a], [b]) => b.localeCompare(a)) // newest first
    .slice(0, lookbackMonths);

  if (relevantMonths.length === 0) return 0;

  const totalNet = relevantMonths.reduce(
    (sum, [, t]) => sum + (t.income - t.expenses - t.savings),
    0,
  );
  return totalNet / relevantMonths.length;
}

export function projectGoal(
  goal: Goal,
  avgMonthlyNet: number,
  assets: Asset[] = [],
): GoalProjection {
  const now = new Date();
  const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const linkedAssetTotal = assets
    .filter((a) => a.goalId === goal.id)
    .reduce((s, a) => s + a.value, 0);
  const effectiveSaved = goal.amountSaved + linkedAssetTotal;
  const remaining = Math.max(0, goal.targetAmount - effectiveSaved);

  // Months remaining until target date (inclusive of target month)
  const [ty, tm] = goal.targetDate.split('-').map(Number);
  const [cy, cm] = currentKey.split('-').map(Number);
  const monthsLeft = Math.max(0, (ty - cy) * 12 + (tm - cm));

  const monthlyRequired = monthsLeft > 0 ? remaining / monthsLeft : Infinity;

  let status: GoalProjection['status'];
  if (effectiveSaved >= goal.targetAmount) {
    status = 'achieved';
  } else if (monthsLeft <= 0) {
    status = 'overdue';
  } else if (avgMonthlyNet <= 0) {
    status = 'not-achievable';
  } else if (monthlyRequired <= avgMonthlyNet) {
    status = 'on-track';
  } else if (monthlyRequired <= avgMonthlyNet * 1.5) {
    status = 'at-risk';
  } else {
    status = 'not-achievable';
  }

  return {
    goal,
    linkedAssetTotal,
    effectiveSaved,
    remaining,
    monthsLeft,
    monthlyRequired,
    avgMonthlyNet,
    status,
  };
}

// ── Store hook ────────────────────────────────────────────────────────────────

export function useStore() {
  const [data, setData] = useState<AppData>(initialData);

  const persist = useCallback((next: AppData) => {
    setData(next);
    saveData(next);
  }, []);

  // ── Categories ──────────────────────────────────────────────────────────────

  const addCategory = useCallback((cat: Omit<Category, 'id' | 'order'>) => {
    setData((prev) => {
      const next: AppData = {
        ...prev,
        categories: [
          ...prev.categories,
          { ...cat, id: uuid(), order: prev.categories.length },
        ],
      };
      saveData(next);
      return next;
    });
  }, []);

  const updateCategory = useCallback(
    (id: string, updates: Partial<Omit<Category, 'id'>>) => {
      setData((prev) => {
        const next: AppData = {
          ...prev,
          categories: prev.categories.map((c) =>
            c.id === id ? { ...c, ...updates } : c
          ),
        };
        saveData(next);
        return next;
      });
    },
    [],
  );

  const deleteCategory = useCallback((id: string) => {
    setData((prev) => {
      const next: AppData = {
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
        entries: prev.entries.filter((e) => e.categoryId !== id),
      };
      saveData(next);
      return next;
    });
  }, []);

  const reorderCategories = useCallback((categories: Category[]) => {
    const reordered = categories.map((c, i) => ({ ...c, order: i }));
    setData((prev) => {
      const next: AppData = { ...prev, categories: reordered };
      saveData(next);
      return next;
    });
  }, []);

  // ── Category Items ──────────────────────────────────────────────────────────

  // Caller must supply the full item including id (use uuid() at the call site so the
  // id is known before the async state update — needed to immediately set an entry value).
  const addItem = useCallback((categoryId: string, item: CategoryItem) => {
    setData((prev) => {
      const next: AppData = {
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === categoryId ? { ...c, items: [...c.items, item] } : c
        ),
      };
      saveData(next);
      return next;
    });
  }, []);

  const updateItem = useCallback(
    (categoryId: string, itemId: string, updates: Partial<Omit<CategoryItem, 'id'>>) => {
      setData((prev) => {
        const next: AppData = {
          ...prev,
          categories: prev.categories.map((c) =>
            c.id === categoryId
              ? {
                  ...c,
                  items: c.items.map((item) =>
                    item.id === itemId ? { ...item, ...updates } : item
                  ),
                }
              : c
          ),
        };
        saveData(next);
        return next;
      });
    },
    [],
  );

  const deleteItem = useCallback((categoryId: string, itemId: string) => {
    setData((prev) => {
      const next: AppData = {
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === categoryId
            ? { ...c, items: c.items.filter((item) => item.id !== itemId) }
            : c
        ),
        entries: prev.entries.filter(
          (e) => !(e.categoryId === categoryId && e.itemId === itemId)
        ),
      };
      saveData(next);
      return next;
    });
  }, []);

  // Move an item from one category to another, retagging all its entries.
  const moveItem = useCallback((fromCategoryId: string, toCategoryId: string, itemId: string) => {
    if (fromCategoryId === toCategoryId) return;
    setData((prev) => {
      const fromCat = prev.categories.find((c) => c.id === fromCategoryId);
      const item = fromCat?.items.find((i) => i.id === itemId);
      if (!item) return prev;
      const next: AppData = {
        ...prev,
        categories: prev.categories.map((c) => {
          if (c.id === fromCategoryId) return { ...c, items: c.items.filter((i) => i.id !== itemId) };
          if (c.id === toCategoryId) return { ...c, items: [...c.items, item] };
          return c;
        }),
        // Retag all entries that belong to this item so they point at the new category
        entries: prev.entries.map((e) =>
          e.categoryId === fromCategoryId && e.itemId === itemId
            ? { ...e, categoryId: toCategoryId }
            : e
        ),
      };
      saveData(next);
      return next;
    });
  }, []);

  // ── Entries ─────────────────────────────────────────────────────────────────

  const setEntry = useCallback(
    (
      categoryId: string,
      itemId: string,
      month: string,
      amount: number,
      note?: string,
    ) => {
      setData((prev) => {
        const existing = prev.entries.find(
          (e) =>
            e.categoryId === categoryId &&
            e.itemId === itemId &&
            e.month === month
        );
        let entries: Entry[];
        if (existing) {
          entries = prev.entries.map((e) =>
            e.id === existing.id ? { ...e, amount, note } : e
          );
        } else {
          entries = [
            ...prev.entries,
            { id: uuid(), categoryId, itemId, month, amount, note },
          ];
        }
        const next: AppData = { ...prev, entries };
        saveData(next);
        return next;
      });
    },
    [],
  );

  const deleteEntry = useCallback(
    (categoryId: string, itemId: string, month: string) => {
      setData((prev) => {
        const next: AppData = {
          ...prev,
          entries: prev.entries.filter(
            (e) =>
              !(
                e.categoryId === categoryId &&
                e.itemId === itemId &&
                e.month === month
              )
          ),
        };
        saveData(next);
        return next;
      });
    },
    [],
  );

  const getEntry = useCallback(
    (categoryId: string, itemId: string, month: string) =>
      data.entries.find(
        (e) =>
          e.categoryId === categoryId &&
          e.itemId === itemId &&
          e.month === month
      ),
    [data.entries],
  );

  // ── Goals ───────────────────────────────────────────────────────────────────

  const addGoal = useCallback((goal: Omit<Goal, 'id' | 'createdAt' | 'order'>) => {
    setData((prev) => {
      const now = new Date();
      const createdAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const maxOrder = prev.goals.length > 0
        ? Math.max(...prev.goals.map((g) => g.order))
        : -1;
      const next: AppData = {
        ...prev,
        goals: [...prev.goals, { ...goal, id: uuid(), createdAt, order: maxOrder + 1 }],
      };
      saveData(next);
      return next;
    });
  }, []);

  const updateGoal = useCallback(
    (id: string, updates: Partial<Omit<Goal, 'id' | 'createdAt'>>) => {
      setData((prev) => {
        const next: AppData = {
          ...prev,
          goals: prev.goals.map((g) => (g.id === id ? { ...g, ...updates } : g)),
        };
        saveData(next);
        return next;
      });
    },
    [],
  );

  const deleteGoal = useCallback((id: string) => {
    setData((prev) => {
      const next: AppData = {
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
        // Unlink any assets that were linked to this goal
        assets: prev.assets.map((a) =>
          a.goalId === id ? { ...a, goalId: undefined } : a
        ),
      };
      saveData(next);
      return next;
    });
  }, []);

  const reorderGoals = useCallback((reordered: Goal[]) => {
    setData((prev) => {
      const next: AppData = {
        ...prev,
        goals: reordered.map((g, i) => ({ ...g, order: i })),
      };
      saveData(next);
      return next;
    });
  }, []);

  // ── Assets ──────────────────────────────────────────────────────────────────

  const addAsset = useCallback((asset: Omit<Asset, 'id'>) => {
    setData((prev) => {
      const next: AppData = {
        ...prev,
        assets: [...prev.assets, { ...asset, id: uuid() }],
      };
      saveData(next);
      return next;
    });
  }, []);

  const updateAsset = useCallback(
    (id: string, updates: Partial<Omit<Asset, 'id'>>) => {
      setData((prev) => {
        const next: AppData = {
          ...prev,
          assets: prev.assets.map((a) =>
            a.id === id ? { ...a, ...updates } : a
          ),
        };
        saveData(next);
        return next;
      });
    },
    [],
  );

  const deleteAsset = useCallback((id: string) => {
    setData((prev) => {
      const next: AppData = {
        ...prev,
        assets: prev.assets.filter((a) => a.id !== id),
      };
      saveData(next);
      return next;
    });
  }, []);

  // ── Import ──────────────────────────────────────────────────────────────────

  const replaceAll = useCallback(
    (incoming: AppData) => {
      persist(migrateData(incoming as Partial<AppData>));
    },
    [persist],
  );

  return {
    categories: [...data.categories].sort((a, b) => a.order - b.order),
    entries: data.entries,
    goals: [...data.goals].sort((a, b) => a.order - b.order),
    assets: data.assets,
    addCategory,
    updateCategory,
    deleteCategory,
    reorderCategories,
    addItem,
    updateItem,
    deleteItem,
    moveItem,
    setEntry,
    deleteEntry,
    getEntry,
    addGoal,
    updateGoal,
    deleteGoal,
    reorderGoals,
    addAsset,
    updateAsset,
    deleteAsset,
    replaceAll,
    rawData: data,
  };
}
