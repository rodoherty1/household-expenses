export type CategoryType = 'income' | 'expense' | 'savings';

export type ItemFrequency = 'monthly' | 'annual';

export interface CategoryItem {
  id: string;
  name: string;
  person?: string;
  frequency: ItemFrequency;   // default 'monthly'
  annualAmount?: number;      // only used when frequency === 'annual'
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  color: string;
  order: number;
  description?: string;
  items: CategoryItem[];
  recurring: boolean;
}

export interface Entry {
  id: string;
  categoryId: string;
  itemId: string;
  month: string; // "YYYY-MM"
  amount: number;
  note?: string;
}

export interface Asset {
  id: string;
  name: string;
  value: number;       // current € value
  note?: string;
  goalId?: string;     // if set, full value contributes to that goal's progress
  updatedAt: string;   // "YYYY-MM" — when value was last recorded
}

export interface Goal {
  id: string;
  name: string;
  description?: string;
  targetAmount: number;
  targetDate: string;   // "YYYY-MM"
  amountSaved: number;  // manually-tracked dedicated cash savings
  color: string;
  createdAt: string;    // "YYYY-MM"
  order: number;        // display order (drag-to-reorder); no effect on calculations
}

export type GoalStatus = 'on-track' | 'at-risk' | 'not-achievable' | 'overdue' | 'achieved';

export interface GoalProjection {
  goal: Goal;
  linkedAssetTotal: number;   // sum of assets whose goalId === goal.id
  effectiveSaved: number;     // amountSaved + linkedAssetTotal
  remaining: number;
  monthsLeft: number;
  monthlyRequired: number;
  avgMonthlyNet: number;
  status: GoalStatus;
}

export interface AppData {
  categories: Category[];
  entries: Entry[];
  goals: Goal[];
  assets: Asset[];
}

export type ViewType = 'monthly' | 'categories' | 'goals' | 'assets' | 'dashboard';
