import type { HouseholdSnapshot } from '../types/models';
import { addDays, addMonthsClamped, todayIso } from './dates';
import type { LoanTerms } from '../types/models';
import { createBaseRecord } from '../store/dataStore';
import { calculatedPayment, initialLoanDue, summarizeLoan, type LoanBill } from './loans';
import { parseSnapshot } from '../store/migrations';

export function buildDemoSnapshot(householdId: string): HouseholdSnapshot {
  const snapshot = parseSnapshot(buildInitialDemoSnapshot(householdId));
  for (const task of snapshot.upkeepTasks) {
    const supply =
      task.title === 'Sample: Replace HVAC air filter' ? '20x25x1 HVAC Filters' :
      task.title === 'Sample: Replace toothbrush heads' ? 'Electric Toothbrush Heads' : null;
    const item = snapshot.inventoryItems.find((i) => i.name === supply);
    if (item) {
      task.supplyInventoryItemId = item.id;
      task.supplyQuantity = 1;
    }
  }

  const car = snapshot.assets.find((a) => a.name === 'Sample: Family SUV');
  if (car) {
    const today = todayIso();
    const nextDue = addDays(today, 4);
    // The example loan started 18 months before its next payment.
    const firstPaymentDate = addMonthsClamped(nextDue, -18, Number(nextDue.slice(8, 10)));
    const base = createBaseRecord(householdId);
    const loan: LoanTerms = {
      lender: 'Sample Credit Union',
      principalCents: 2800000,
      apr: 5.9,
      termMonths: 72,
      firstPaymentDate,
      monthlyPaymentCents: calculatedPayment(2800000, 5.9, 72),
      paymentOverridden: false,
      extraPrincipalCents: 0,
      balanceOverrideCents: null,
      balanceAsOf: null,
      startSequence: 0,
      overrideSequence: 0,
    };
    const bill: LoanBill = {
      ...base,
      payee: 'Sample: SUV auto loan',
      amountCents: loan.monthlyPaymentCents,
      dueDay: Number(firstPaymentDate.slice(8, 10)),
      recurrence: 'monthly',
      nextDueAt: firstPaymentDate,
      autopay: true,
      category: 'Auto & Transport',
      notes: 'Sample loan linked to the sample SUV for reference.',
      type: 'loan',
      loan,
      assetId: car.id,
    };
    const previous = summarizeLoan(bill).remaining[17];
    if (previous) {
      loan.balanceOverrideCents = previous.balanceCents;
      loan.balanceAsOf = previous.date;
      bill.nextDueAt = initialLoanDue(loan);
    }
    snapshot.bills.push(bill);
  }
  // Sample reserve balance, recorded at the start of this month.
  snapshot.household.reserveBalanceCents = 900000;
  snapshot.household.reserveBalanceAsOf = todayIso().slice(0, 8) + '01';
  snapshot.household.reserveInflationPercent = null;
  return snapshot;
}

function buildInitialDemoSnapshot(householdId: string): unknown {
  const now = new Date().toISOString();
  const today = todayIso();

  const makeMeta = () => ({
    householdId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  const m1 = crypto.randomUUID();
  const m2 = crypto.randomUUID();
  const assetHvac = crypto.randomUUID();
  const assetDishwasher = crypto.randomUUID();
  const assetCar = crypto.randomUUID();
  const invFilter = crypto.randomUUID();
  const invBrush = crypto.randomUUID();
  const invCoffee = crypto.randomUUID();

  return {
    version: 1,
    exportedAt: now,
    household: {
      id: householdId,
      name: 'Sample Household',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    members: [
      { id: m1, name: 'Person A', role: 'owner', color: '#1F5E4B', ...makeMeta() },
      { id: m2, name: 'Person B', role: 'adult', color: '#4A5D73', ...makeMeta() },
    ],
    calendarEvents: [
      {
        id: crypto.randomUUID(),
        title: 'Sample: Dentist cleaning',
        date: addDays(today, 2),
        startTime: '09:30',
        endTime: '10:30',
        allDay: false,
        memberId: m1,
        notes: 'Bring insurance card.',
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        title: 'Sample: Family dinner',
        date: addDays(today, 4),
        startTime: '18:00',
        endTime: '20:30',
        allDay: false,
        memberId: null,
        notes: '',
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        title: 'Sample: Bulk trash pickup',
        date: addDays(today, 9),
        startTime: null,
        endTime: null,
        allDay: true,
        memberId: null,
        notes: 'Curb by 6 AM.',
        ...makeMeta(),
      },
    ],
    groceryItems: [
      {
        id: crypto.randomUUID(),
        name: 'Paper towels',
        quantity: '1 pack',
        store: 'Costco',
        checked: false,
        inventoryItemId: null,
        notes: '',
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Sourdough loaf',
        quantity: '1',
        store: "Trader Joe's",
        checked: false,
        inventoryItemId: null,
        notes: '',
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Tri-tip roast',
        quantity: '2 lbs',
        store: 'Wild Fork',
        checked: false,
        inventoryItemId: null,
        notes: '',
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Corn tortillas',
        quantity: '2 packs',
        store: 'Vallarta',
        checked: true,
        inventoryItemId: null,
        notes: '',
        ...makeMeta(),
      },
    ],
    assets: [
      {
        id: assetHvac,
        name: 'Sample: 4-Ton Heat Pump HVAC',
        category: 'HVAC & Mechanical',
        purchaseDate: '2024-05-15',
        costCents: 1200000,
        usefulLifeYears: 15,
        salvageValueCents: 0,
        warrantyExpiresAt: '2034-05-15',
        serialNumber: 'SAMPLE-HVAC-01',
        location: 'Side yard / Attic',
        notes: '10-year parts warranty.',
        ...makeMeta(),
      },
      {
        id: assetDishwasher,
        name: 'Sample: Dishwasher',
        category: 'Appliances',
        purchaseDate: '2025-02-10',
        costCents: 120000,
        usefulLifeYears: 10,
        salvageValueCents: 10000,
        warrantyExpiresAt: '2027-02-10',
        serialNumber: 'SAMPLE-DW-02',
        location: 'Kitchen',
        notes: '',
        ...makeMeta(),
      },
      {
        id: assetCar,
        name: 'Sample: Family SUV',
        category: 'Vehicles',
        purchaseDate: '2023-08-20',
        costCents: 3500000,
        usefulLifeYears: 10,
        salvageValueCents: 1000000,
        warrantyExpiresAt: '2028-08-20',
        serialNumber: 'SAMPLE-VIN-03',
        location: 'Garage',
        notes: '',
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Sample: Water heater',
        category: 'Plumbing & Water',
        purchaseDate: addMonthsClamped(today, -139),
        costCents: 240000,
        usefulLifeYears: 12,
        salvageValueCents: 0,
        warrantyExpiresAt: null,
        serialNumber: '',
        location: 'Garage',
        notes: '',
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Sample: Refrigerator',
        category: 'Appliances',
        purchaseDate: addMonthsClamped(today, -80),
        costCents: 280000,
        usefulLifeYears: 13,
        salvageValueCents: 0,
        warrantyExpiresAt: null,
        serialNumber: '',
        location: 'Kitchen',
        notes: '',
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Sample: Washer and dryer pair',
        category: 'Appliances',
        purchaseDate: addMonthsClamped(today, -128),
        costCents: 190000,
        usefulLifeYears: 10,
        salvageValueCents: 0,
        warrantyExpiresAt: null,
        serialNumber: '',
        location: 'Laundry room',
        notes: '',
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Sample: Whole-house water filtration and softener system',
        category: 'Plumbing & Water',
        purchaseDate: addMonthsClamped(today, -50),
        costCents: 320000,
        usefulLifeYears: 15,
        salvageValueCents: 0,
        warrantyExpiresAt: null,
        serialNumber: '',
        location: '',
        notes: '',
        replacementCostCents: 400000,
        ...makeMeta(),
      },
    ],
    upkeepTasks: [
      {
        id: crypto.randomUUID(),
        title: 'Sample: Replace HVAC air filter',
        category: 'HVAC & Air',
        intervalValue: 3,
        intervalUnit: 'months',
        lastDoneAt: addDays(today, -92),
        nextDueAt: addDays(today, -2),
        assetId: assetHvac,
        notes: 'Hallway return.',
        history: [{ id: crypto.randomUUID(), doneAt: addDays(today, -92), note: 'MERV 11' }],
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        title: 'Sample: Replace toothbrush heads',
        category: 'Personal & Health',
        intervalValue: 3,
        intervalUnit: 'months',
        lastDoneAt: addDays(today, -87),
        nextDueAt: addDays(today, 3),
        assetId: null,
        notes: 'Linen closet.',
        history: [{ id: crypto.randomUUID(), doneAt: addDays(today, -87), note: '' }],
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        title: 'Sample: Clean dishwasher filter',
        category: 'Appliances',
        intervalValue: 1,
        intervalUnit: 'months',
        lastDoneAt: addDays(today, -26),
        nextDueAt: addDays(today, 4),
        assetId: assetDishwasher,
        notes: '',
        history: [],
        ...makeMeta(),
      },
    ],
    chores: [
      {
        id: crypto.randomUUID(),
        title: 'Sample: Take trash bins to curb',
        recurrence: 'weekly',
        nextDueAt: today,
        assigneeIds: [m1, m2],
        currentAssigneeIndex: 0,
        lastCompletedAt: addDays(today, -7),
        notes: '',
        history: [{ id: crypto.randomUUID(), doneAt: addDays(today, -7), memberId: m2 }],
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        title: 'Sample: Vacuum downstairs',
        recurrence: 'weekly',
        nextDueAt: addDays(today, 2),
        assigneeIds: [m1, m2],
        currentAssigneeIndex: 1,
        lastCompletedAt: addDays(today, -5),
        notes: '',
        history: [],
        ...makeMeta(),
      },
    ],
    bills: [
      {
        id: crypto.randomUUID(),
        payee: 'Sample: Electric Utility',
        amountCents: 18000,
        dueDay: 5,
        recurrence: 'monthly',
        nextDueAt: addDays(today, 3),
        autopay: true,
        category: 'Utilities',
        notes: '',
        paymentHistory: [{ id: crypto.randomUUID(), paidAt: addDays(today, -27), amountCents: 17500, note: 'Autopay' }],
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        payee: 'Sample: Water District',
        amountCents: 7000,
        dueDay: 12,
        recurrence: 'monthly',
        nextDueAt: addDays(today, 10),
        autopay: true,
        category: 'Utilities',
        notes: '',
        paymentHistory: [],
        ...makeMeta(),
      },
      {
        id: crypto.randomUUID(),
        payee: 'Sample: Home & Auto Insurance',
        amountCents: 60000,
        dueDay: 1,
        recurrence: 'quarterly',
        nextDueAt: addDays(today, 22),
        autopay: false,
        category: 'Insurance',
        notes: '',
        paymentHistory: [],
        ...makeMeta(),
      },
    ],
    inventoryItems: [
      {
        id: invFilter,
        name: '20x25x1 HVAC Filters',
        location: 'Garage shelf',
        quantity: 1,
        unit: 'filters',
        reorderThreshold: 2,
        preferredStore: 'Costco',
        cadenceDays: 90,
        lastPurchasedAt: addDays(today, -180),
        nextRestockAt: addDays(today, -1),
        notes: '',
        ...makeMeta(),
      },
      {
        id: invBrush,
        name: 'Electric Toothbrush Heads',
        location: 'Linen closet',
        quantity: 1,
        unit: 'heads',
        reorderThreshold: 2,
        preferredStore: 'Costco',
        cadenceDays: 90,
        lastPurchasedAt: addDays(today, -170),
        nextRestockAt: addDays(today, 2),
        notes: '',
        ...makeMeta(),
      },
      {
        id: invCoffee,
        name: 'Whole Bean Coffee',
        location: 'Pantry',
        quantity: 1,
        unit: 'bags',
        reorderThreshold: 1,
        preferredStore: "Trader Joe's",
        cadenceDays: 21,
        lastPurchasedAt: addDays(today, -18),
        nextRestockAt: addDays(today, 3),
        notes: '',
        ...makeMeta(),
      },
    ],
  };
}
