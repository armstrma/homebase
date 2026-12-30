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

export interface UpkeepLogEntry {
  id: string;
  doneAt: string; // YYYY-MM-DD
  note: string;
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

export interface UpkeepTask extends BaseRecord {
  title: string;
  category: string;
  intervalValue: number;
  intervalUnit: IntervalUnit;
  lastDoneAt: string | null; // YYYY-MM-DD
  nextDueAt: string; // YYYY-MM-DD
  assetId: string | null;
  notes: string;
  history: UpkeepLogEntry[];
}

export type ChoreRecurrence = 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface ChoreLogEntry {
  id: string;
  doneAt: string; // YYYY-MM-DD
  memberId: string | null;
}

export interface Chore extends BaseRecord {
  title: string;
  recurrence: ChoreRecurrence;
  nextDueAt: string; // YYYY-MM-DD
  assigneeIds: string[];
  currentAssigneeIndex: number;
  lastCompletedAt: string | null; // YYYY-MM-DD
  notes: string;
  history: ChoreLogEntry[];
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

export interface BillPaymentEntry {
  id: string;
  paidAt: string; // YYYY-MM-DD
  amountCents: number;
  note: string;
}

export interface Bill extends BaseRecord {
  payee: string;
  amountCents: number;
  dueDay: number; // 1-31
  recurrence: BillRecurrence;
  nextDueAt: string; // YYYY-MM-DD
  autopay: boolean;
  category: string;
  notes: string;
  paymentHistory: BillPaymentEntry[];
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
  costCents: number;
  usefulLifeYears: number;
  salvageValueCents: number;
  warrantyExpiresAt: string | null; // YYYY-MM-DD
  serialNumber: string;
  location: string;
  notes: string;
}

export type EntityName =
  | 'members'
  | 'calendarEvents'
  | 'groceryItems'
  | 'upkeepTasks'
  | 'chores'
  | 'bills'
  | 'inventoryItems'
  | 'assets';

export interface EntityMap {
  members: Member;
  calendarEvents: CalendarEvent;
  groceryItems: GroceryItem;
  upkeepTasks: UpkeepTask;
  chores: Chore;
  bills: Bill;
  inventoryItems: InventoryItem;
  assets: Asset;
}

export interface HouseholdSnapshot {
  version: 1;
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
  | 'settings';
