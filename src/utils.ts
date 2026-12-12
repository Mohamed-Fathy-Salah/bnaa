import type { MinMax, Range } from './types';

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Resolve a range, treating an empty `to` as equal to `from`. */
export const rangeOf = (r: Range): MinMax => {
  const from = Number(r.from) || 0;
  const to = r.to === undefined || r.to === null || Number.isNaN(r.to) ? from : Number(r.to);
  return { min: Math.min(from, to), max: Math.max(from, to) };
};

/** 1/x for a rate, with 0 (not entered) staying 0. */
const inv = (x: number) => (x > 0 ? 1 / x : 0);

/** Days per unit from units per day: the fastest rate gives the fewest days. */
export const invertRange = (r: MinMax): MinMax => ({ min: inv(r.max), max: inv(r.min) });

/** Turns a days-per-unit range into units per day or back, keeping three significant digits. */
export const flipRange = (r: Range): Range => {
  const f = (x: number) => Number(inv(x).toPrecision(3));
  return { from: f(Number(r.from) || 0), to: r.to === undefined || r.to === null || Number.isNaN(r.to) ? r.to : f(r.to) };
};

export const zero = (): MinMax => ({ min: 0, max: 0 });
export const add = (a: MinMax, b: MinMax): MinMax => ({ min: a.min + b.min, max: a.max + b.max });
export const scale = (a: MinMax, k: number): MinMax => ({ min: a.min * k, max: a.max * k });
export const mid = (a: MinMax): number => (a.min + a.max) / 2;

/** Whole calendar days between two ISO dates, counting both ends. */
export const daysBetween = (start: string, end: string): number => {
  const ms = Date.parse(end) - Date.parse(start);
  if (Number.isNaN(ms)) return 0;
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
};

export const todayISO = (): string => new Date().toISOString().slice(0, 10);

export const downloadFile = (filename: string, content: string, type = 'application/json') => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
