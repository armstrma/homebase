import type { IntervalUnit } from '../types/models';

export interface UpkeepTemplate {
  key: string;
  title: string;
  category: string;
  intervalValue: number;
  intervalUnit: IntervalUnit;
  notes: string;
  suggestedSupply?: string;
}

export const UPKEEP_TEMPLATES: UpkeepTemplate[] = [
  {
    key: 'hvac-filter',
    title: 'Replace HVAC air filter',
    category: 'HVAC & Air',
    intervalValue: 3,
    intervalUnit: 'months',
    notes: 'Check MERV rating and filter dimensions before ordering.',
    suggestedSupply: 'HVAC air filter',
  },
  {
    key: 'toothbrush-heads',
    title: 'Replace electric toothbrush heads',
    category: 'Personal & Health',
    intervalValue: 3,
    intervalUnit: 'months',
    notes: 'Swap all household brush heads quarterly.',
  },
  {
    key: 'fridge-water-filter',
    title: 'Replace refrigerator water filter',
    category: 'Appliances',
    intervalValue: 6,
    intervalUnit: 'months',
    notes: 'Flush 2–3 gallons through the dispenser after installing.',
    suggestedSupply: 'Refrigerator water filter',
  },
  {
    key: 'smoke-co-batteries',
    title: 'Test smoke & CO detectors and replace batteries',
    category: 'Safety',
    intervalValue: 6,
    intervalUnit: 'months',
    notes: 'Check expiration date on units (typically 7–10 years).',
  },
  {
    key: 'water-heater-flush',
    title: 'Flush water heater sediment',
    category: 'Plumbing & Water',
    intervalValue: 1,
    intervalUnit: 'years',
    notes: 'Drain several gallons from drain valve to clear scale and inspect anode rod.',
  },
  {
    key: 'gutters',
    title: 'Clean rain gutters and downspouts',
    category: 'Exterior & Yard',
    intervalValue: 6,
    intervalUnit: 'months',
    notes: 'Clear leaves before winter rain season and after spring winds.',
  },
  {
    key: 'dryer-vent',
    title: 'Clean dryer vent duct',
    category: 'Appliances',
    intervalValue: 1,
    intervalUnit: 'years',
    notes: 'Brush out lint from the wall duct to exterior hood.',
  },
  {
    key: 'dishwasher-filter',
    title: 'Clean dishwasher filter & run cleaning cycle',
    category: 'Appliances',
    intervalValue: 1,
    intervalUnit: 'months',
    notes: 'Rinse mesh filter under hot water and wipe door gasket.',
  },
  {
    key: 'garage-door',
    title: 'Lubricate garage door tracks, hinges, and springs',
    category: 'Exterior & Yard',
    intervalValue: 6,
    intervalUnit: 'months',
    notes: 'Use silicone or lithium garage door lubricant; test auto-reverse sensor.',
  },
  {
    key: 'range-hood',
    title: 'Degrease range hood baffle filter',
    category: 'Appliances',
    intervalValue: 2,
    intervalUnit: 'months',
    notes: 'Soak in hot water with dish soap or run through dishwasher.',
  },
  {
    key: 'under-sink-check',
    title: 'Inspect under-sink traps and supply shutoffs',
    category: 'Plumbing & Water',
    intervalValue: 6,
    intervalUnit: 'months',
    notes: 'Check kitchen and bathroom cabinets for slow drips or corrosion.',
  },
  {
    key: 'fire-extinguisher',
    title: 'Inspect fire extinguisher pressure gauge',
    category: 'Safety',
    intervalValue: 6,
    intervalUnit: 'months',
    notes: 'Verify needle is in green zone and pin/seal are intact.',
  },
  {
    key: 'mattress-rotate',
    title: 'Rotate mattresses 180 degrees',
    category: 'General',
    intervalValue: 6,
    intervalUnit: 'months',
    notes: 'Helps prevent uneven wear.',
  },
  {
    key: 'vehicle-tires',
    title: 'Check vehicle tire pressure and tread',
    category: 'Vehicle',
    intervalValue: 1,
    intervalUnit: 'months',
    notes: 'Check cold PSI against door jamb placard, including spare.',
  },
  {
    key: 'coffee-descale',
    title: 'Descale coffee maker / espresso machine',
    category: 'Appliances',
    intervalValue: 3,
    intervalUnit: 'months',
    notes: 'Run descaling solution and two fresh water rinse cycles.',
  },
];
