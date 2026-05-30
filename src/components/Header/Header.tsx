import { Home, List, BarChart2, Download, Upload, Target, Landmark } from 'lucide-react';
import type { ViewType } from '../../types';

interface HeaderProps {
  view: ViewType;
  onViewChange: (v: ViewType) => void;
  onExport: () => void;
  onImport: () => void;
}

const navItems: { id: ViewType; label: string; icon: React.ReactNode }[] = [
  { id: 'monthly',    label: 'Monthly Entry', icon: <Home size={18} /> },
  { id: 'categories', label: 'Categories',    icon: <List size={18} /> },
  { id: 'goals',      label: 'Goals',         icon: <Target size={18} /> },
  { id: 'assets',     label: 'Assets',        icon: <Landmark size={18} /> },
  { id: 'dashboard',  label: 'Dashboard',     icon: <BarChart2 size={18} /> },
];

export default function Header({ view, onViewChange, onExport, onImport }: HeaderProps) {
  return (
    <header className="bg-white border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center">
            <span className="text-white font-bold text-sm">€</span>
          </div>
          <h1 className="text-lg font-semibold text-slate-800">Household Expenses</h1>
        </div>

        <nav className="flex gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                view === item.id
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex gap-2">
          <button
            onClick={onImport}
            className="flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            title="Import data from JSON file"
          >
            <Upload size={16} />
            Import
          </button>
          <button
            onClick={onExport}
            className="flex items-center gap-2 px-3 py-2 text-sm bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg transition-colors"
            title="Export data to JSON file"
          >
            <Download size={16} />
            Export
          </button>
        </div>
      </div>
    </header>
  );
}
