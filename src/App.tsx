import { useState } from 'react';
import Header from './components/Header/Header';
import CategoryManager from './components/CategoryManager/CategoryManager';
import MonthlyEntry from './components/MonthlyEntry/MonthlyEntry';
import Dashboard from './components/Dashboard/Dashboard';
import Goals from './components/Goals/Goals';
import Assets from './components/Assets/Assets';
import { useStore } from './hooks/useStore';
import { exportToFile, importFromFile } from './utils/storage';
import type { ViewType } from './types';

export default function App() {
  const [view, setView] = useState<ViewType>('monthly');
  const [importError, setImportError] = useState<string | null>(null);

  const {
    categories,
    entries,
    goals,
    assets,
    addCategory,
    updateCategory,
    deleteCategory,
    addItem,
    updateItem,
    deleteItem,
    moveItem,
    setEntry,
    deleteEntry,
    addGoal,
    updateGoal,
    deleteGoal,
    reorderGoals,
    addAsset,
    updateAsset,
    deleteAsset,
    replaceAll,
    rawData,
  } = useStore();

  const handleExport = () => exportToFile(rawData);

  const handleImport = async () => {
    try {
      setImportError(null);
      const data = await importFromFile();
      replaceAll(data);
    } catch (err) {
      setImportError((err as Error).message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Header
        view={view}
        onViewChange={setView}
        onExport={handleExport}
        onImport={handleImport}
      />

      {importError && (
        <div className="max-w-4xl mx-auto mt-4 px-6 w-full">
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">
            Import failed: {importError}
          </div>
        </div>
      )}

      <main className="flex-1">
        {view === 'monthly' && (
          <MonthlyEntry
            categories={categories}
            entries={entries}
            onSetEntry={setEntry}
            onDeleteEntry={deleteEntry}
            onAddItem={addItem}
            onUpdateItem={updateItem}
            onDeleteItem={deleteItem}
            onMoveItem={moveItem}
          />
        )}
        {view === 'categories' && (
          <CategoryManager
            categories={categories}
            onAdd={addCategory}
            onUpdate={updateCategory}
            onDelete={deleteCategory}
          />
        )}
        {view === 'goals' && (
          <Goals
            goals={goals}
            categories={categories}
            entries={entries}
            assets={assets}
            onAdd={addGoal}
            onUpdate={updateGoal}
            onDelete={deleteGoal}
            onReorder={reorderGoals}
          />
        )}
        {view === 'assets' && (
          <Assets
            assets={assets}
            goals={goals}
            categories={categories}
            entries={entries}
            onAdd={addAsset}
            onUpdate={updateAsset}
            onDelete={deleteAsset}
          />
        )}
        {view === 'dashboard' && (
          <Dashboard
            categories={categories}
            entries={entries}
            goals={goals}
            assets={assets}
            onNavigateGoals={() => setView('goals')}
          />
        )}
      </main>

      <footer className="text-center text-xs text-slate-400 py-4 border-t border-slate-200 bg-white">
        Household Expenses &mdash; data stored locally in your browser
      </footer>
    </div>
  );
}
