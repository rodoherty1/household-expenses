import { v4 as uuid } from 'uuid';
import type { Category } from '../types';

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: uuid(), name: 'Monthly Salaries', type: 'income', color: '#22c55e', order: 0,
    description: 'Net monthly take-home pay',
    items: [], recurring: true,
  },
  {
    id: uuid(), name: 'Monthly Savings', type: 'savings', color: '#3b82f6', order: 1,
    description: 'Pension, shares, savings accounts, etc.',
    items: [], recurring: true,
  },
  {
    id: uuid(), name: 'Monthly Financial Commitments', type: 'expense', color: '#ef4444', order: 2,
    description: 'Regular monthly obligations (mortgage, rent, etc.)',
    items: [], recurring: true,
  },
  {
    id: uuid(), name: 'Annual Financial Commitments', type: 'expense', color: '#f97316', order: 3,
    description: 'TV licence, insurances, car tax (monthly portion)',
    items: [], recurring: true,
  },
  {
    id: uuid(), name: 'Transport', type: 'expense', color: '#8b5cf6', order: 4,
    description: 'Car loans, fuel, servicing',
    items: [], recurring: true,
  },
  {
    id: uuid(), name: 'Weekly Food', type: 'expense', color: '#06b6d4', order: 5,
    description: 'Groceries and household food shopping',
    items: [], recurring: true,
  },
  {
    id: uuid(), name: 'Family Expenses', type: 'expense', color: '#ec4899', order: 6,
    description: 'Doctors, dentist, school costs, etc.',
    items: [], recurring: true,
  },
  {
    id: uuid(), name: 'General', type: 'expense', color: '#94a3b8', order: 7,
    description: 'Bins, subscriptions, pocket money, clubs, shoes',
    items: [], recurring: true,
  },
  {
    id: uuid(), name: 'Entertainment', type: 'expense', color: '#eab308', order: 8,
    description: 'Dinners out, coffees, movies, family day-outs',
    items: [], recurring: false,
  },
  {
    id: uuid(), name: 'Family Holidays', type: 'expense', color: '#14b8a6', order: 9,
    description: 'Annual holiday and short-breaks',
    items: [], recurring: false,
  },
  {
    id: uuid(), name: 'One-Off Expenses', type: 'expense', color: '#f43f5e', order: 10,
    description: 'Furniture, unforeseen costs',
    items: [], recurring: false,
  },
];
