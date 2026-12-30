export interface BaseRecord {
  id: string;
  householdId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Household {
  id: string;
  name: string;
  isDemo: boolean;
  /** Maintenance reserve balance, in cents. Null when not recorded. */
  reserveBalanceCents?: number | null;
  /** Date the reserve balance was recorded. */
  reserveBalanceAsOf?: string | null;
  /** Annual replacement-cost inflation for the reserve study, in percent. Null means the default. */
  reserveInflationPercent?: number | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export type MemberRole = 'owner' | 'adult' | 'child';

export interface Member extends BaseRecord {
  name: string;
  role: MemberRole;
  color: string;
}

export interface CalendarEvent extends BaseRecord {
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string | null; // HH:MM
  endTime: string | null; // HH:MM
  allDay: boolean;
  memberId: string | null;
  notes: string;
}

export const STORES = [
  'Costco',
  "Trader Joe's",
  'Walmart',
  'Ralphs',
  'Vons',
  'Stater Bros.',
  'Aldi',
  'Vallarta',
  'Wild Fork',
  'Other',
] as const;

export type StoreName = (typeof STORES)[number];

export interface RestockCycle {
  /** Current low-stock cycle has been added to groceries or dismissed. */
  lowHandled: boolean;
  /** Recurring purchase date that has been added to groceries or dismissed. */
  recurringHandled: string | null;
}

export interface GroceryRestock {
  quantity: number;
  previousLastPurchasedAt: string | null;
  previousNextRestockAt: string | null;
  appliedLastPurchasedAt: string;
  appliedNextRestockAt: string | null;
  previousCycle: RestockCycle;
}

export type GrocerySource = 'low-stock' | 'recurring' | 'low-stock-and-recurring' | 'inventory';

export interface GroceryItem extends BaseRecord {
  /** Numeric amount to add to the linked inventory item when checked. */
  restockQuantity?: number;
  restockUnit?: string;
  source?: GrocerySource;
  restocked?: GroceryRestock | null;
  name: string;
  quantity: string;
  store: string;
  checked: boolean;
  inventoryItemId: string | null;
  notes: string;
}

export type IntervalUnit = 'days' | 'weeks' | 'months' | 'years';

export interface SupplyLink {
  supplyInventoryItemId?: string | null;
  supplyQuantity?: number | null;
}

export const UPKEEP_CATEGORIES = [
  'HVAC & Air',
  'Plumbing & Water',
  'Appliances',
  'Safety',
  'Exterior & Yard',
  'Personal & Health',
  'Vehicle',
  'General',
] as const;

export interface UpkeepTask extends BaseRecord, SupplyLink {
  title: string;
  category: string;
  intervalValue: number;
  intervalUnit: IntervalUnit;
  lastDoneAt: string | null; // YYYY-MM-DD
  nextDueAt: string; // YYYY-MM-DD
  assetId: string | null;
  notes: string;
}

export type ChoreRecurrence = 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface Chore extends BaseRecord, SupplyLink {
  title: string;
  recurrence: ChoreRecurrence;
  nextDueAt: string; // YYYY-MM-DD
  currentAssigneeIndex: number;
  lastCompletedAt: string | null; // YYYY-MM-DD
  notes: string;
}

export type BillRecurrence = 'monthly' | 'quarterly' | 'annual' | 'one-time';

export const BILL_CATEGORIES = [
  'Housing',
  'Utilities',
  'Insurance',
  'Internet & Phone',
  'Subscriptions',
  'Auto & Transport',
  'Property Tax & HOA',
  'Other',
] as const;

export interface LoanTerms {
  lender: string;
  principalCents: number;
  /** Annual percentage rate, for example 5.9. */
  apr: number;
  termMonths: number;
  firstPaymentDate: string;
  /** Principal and interest payment, excluding extra principal. */
  monthlyPaymentCents: number;
  paymentOverridden: boolean;
  extraPrincipalCents: number;
  /** Principal remaining at the end of balanceAsOf, for a loan already in progress. */
  balanceOverrideCents: number | null;
  balanceAsOf: string | null;
  /** Payments at or below this sequence predate making this bill a loan. */
  startSequence: number;
  /** Payments at or below this sequence are reflected in the balance override. */
  overrideSequence: number;
}

export interface LoanSplit {
  principalCents: number;
  interestCents: number;
  balanceCents: number;
}

export interface Bill extends BaseRecord {
  type?: 'regular' | 'loan';
  loan?: LoanTerms | null;
  /** Reference to a capitalized asset. Does not affect the asset's accounting. */
  assetId?: string | null;
  payee: string;
  amountCents: number;
  dueDay: number; // 1-31
  recurrence: BillRecurrence;
  nextDueAt: string; // YYYY-MM-DD
  autopay: boolean;
  category: string;
  notes: string;
}

export interface Completion extends BaseRecord {
  sourceType: 'chore' | 'upkeep';
  sourceId: string;
  doneAt: string; // YYYY-MM-DD
  memberId: string | null;
  note: string;
  previousNextDueAt: string | null;
  previousLastDoneAt: string | null;
  previousAssigneeIndex: number | null;
  supplyInventoryItemId: string | null;
  supplyDeducted: number;
  /** Recording order within the source record; higher values are newer. */
  sequence: number;
}

export interface BillPayment extends BaseRecord {
  billId: string;
  /** Null for payments migrated from v1, which did not record the due date. */
  dueDate: string | null;
  paidAt: string; // YYYY-MM-DD
  amountCents: number;
  note: string;
  previousNextDueAt: string | null;
  sequence: number;
  loanSplit?: LoanSplit | null;
}

export interface ChoreAssignee extends BaseRecord {
  choreId: string;
  memberId: string;
  position: number;
}

export interface InventoryItem extends BaseRecord {
  name: string;
  location: string;
  quantity: number;
  unit: string;
  reorderThreshold: number;
  preferredStore: string;
  cadenceDays: number | null;
  lastPurchasedAt: string | null; // YYYY-MM-DD
  nextRestockAt: string | null; // YYYY-MM-DD
  reorderQuantity?: number | null;
  restockCycle?: RestockCycle;
  notes: string;
}

export const ASSET_CATEGORIES = [
  'Appliances',
  'HVAC & Mechanical',
  'Electronics & Computing',
  'Vehicles',
  'Furniture & Home',
  'Tools & Outdoor',
  'Solar & Energy',
  'Other',
] as const;

export interface Asset extends BaseRecord {
  name: string;
  category: string;
  purchaseDate: string; // YYYY-MM-DD
  placedInServiceDate: string; // YYYY-MM-DD
  costCents: number;
  additionalCostCents: number;
  disposedDate: string | null; // YYYY-MM-DD
  usefulLifeYears: number;
  salvageValueCents: number;
  warrantyExpiresAt: string | null; // YYYY-MM-DD
  serialNumber: string;
  location: string;
  notes: string;
  /** Replacement cost override for the reserve study, in cents. Null uses the inflated estimate. */
  replacementCostCents?: number | null;
  /** Leave this asset out of the maintenance reserve study. */
  excludeFromReserve?: boolean;
}

export type EntityName =
  | 'members'
  | 'calendarEvents'
  | 'groceryItems'
  | 'upkeepTasks'
  | 'chores'
  | 'bills'
  | 'inventoryItems'
  | 'assets'
  | 'completions'
  | 'billPayments'
  | 'choreAssignees';

export interface EntityMap {
  members: Member;
  calendarEvents: CalendarEvent;
  groceryItems: GroceryItem;
  upkeepTasks: UpkeepTask;
  chores: Chore;
  bills: Bill;
  inventoryItems: InventoryItem;
  assets: Asset;
  completions: Completion;
  billPayments: BillPayment;
  choreAssignees: ChoreAssignee;
}

export interface HouseholdSnapshot {
  version: 5;
  exportedAt: string;
  household: Household;
  members: Member[];
  calendarEvents: CalendarEvent[];
  groceryItems: GroceryItem[];
  upkeepTasks: UpkeepTask[];
  chores: Chore[];
  bills: Bill[];
  inventoryItems: InventoryItem[];
  assets: Asset[];
  completions: Completion[];
  billPayments: BillPayment[];
  choreAssignees: ChoreAssignee[];
}

export type ThemeMode = 'system' | 'light' | 'dark';

export type NavSection =
  | 'today'
  | 'calendar'
  | 'lists'
  | 'upkeep'
  | 'chores'
  | 'bills'
  | 'stuff'
  | 'settings'
  | 'insights';
