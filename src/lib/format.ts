export const MEMBER_COLORS = ['#1F5E4B', '#4A5D73', '#7A543E', '#6B6438', '#3D6B6B'];

const unchanged = new Set([
  'oz', 'lbs', 'pcs', 'gas', 'glass', 'molasses', 'series', 'species',
  'oats', 'grits', 'supplies', 'clothes', 'sheets',
]);

function singular(unit: string): string {
  const lower = unit.toLowerCase();
  if (lower === 'sheets') return unit.slice(0, -1);
  if (lower === 'supplies') return unit.slice(0, -3) + 'y';
  if (unchanged.has(lower)) return unit;
  // Preserve compound units such as "20 oz bottles" by changing the final word.
  const parts = unit.split(' ');
  const last = parts[parts.length - 1];
  const word = last.toLowerCase();
  let result = last;
  if (word.length <= 2) return unit;
  if (/(ss|us|is)$/.test(word)) return unit;
  if (/[^aeiou]ies$/.test(word)) result = last.slice(0, -3) + (last.endsWith('IES') ? 'Y' : 'y');
  else if (/(ches|shes|xes|zes|sses)$/.test(word)) result = last.slice(0, -2);
  else if (word.endsWith('s')) result = last.slice(0, -1);
  parts[parts.length - 1] = result;
  return parts.join(' ');
}

export function formatQty(n: number, unit: string | null | undefined): string {
  const u = (unit ?? '').trim();
  if (!u) return String(n);
  const one = new Intl.PluralRules('en-US').select(n) === 'one';
  return String(n) + ' ' + (one ? singular(u) : u);
}
