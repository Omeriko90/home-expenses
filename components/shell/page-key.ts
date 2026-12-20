export const PageKey = {
  Dashboard: "dashboard",
  Transactions: "transactions",
  Income: "income",
  Categories: "categories",
  Budgets: "budgets",
  Goals: "goals",
  Planning: "planning",
  Loans: "loans",
  Investments: "investments",
  Settings: "settings",
} as const;

export type PageKeyValue = (typeof PageKey)[keyof typeof PageKey];

export const PAGE_KEYS = Object.values(PageKey);
