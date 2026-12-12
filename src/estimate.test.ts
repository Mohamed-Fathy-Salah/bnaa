import { describe, expect, it } from 'vitest';
import { componentWouldCycle, estimateFlat, wouldCycle } from './estimate';
import { duplicateFlat } from './flatOps';
import type { Flat, FlatStep, Material } from './types';
import { daysBetween, flipRange, rangeOf } from './utils';

const paint: Material = {
  id: 'paint',
  name: 'Paint',
  categoryId: 'mc-paint',
  unit: 'm2',
  basis: 'wallArea',
  factor: 1,
  materialPrice: { from: 10, to: 20 },
  workerPrice: { from: 5 },
  daysPerUnit: { from: 0.1, to: null },
  roomCategoryIds: [],
  autoAdd: true,
  components: [],
  timeEntry: 'daysPerUnit',
};

const tiles: Material = {
  ...paint,
  id: 'tiles',
  basis: 'floorArea',
  factor: 1.1,
  materialPrice: { from: 100 },
  workerPrice: { from: 50 },
  daysPerUnit: { from: 0.5, to: 1 },
  roomCategoryIds: ['bath'],
};

const step = (id: string, materialId: string, dependsOn: string[] = []): FlatStep => ({
  id,
  name: id,
  materialCategoryIds: [],
  roomIds: 'all',
  materials: [{ id: `${id}-l`, materialId, roomIds: 'auto', overrides: {} }],
  dependsOn,
});

const flat = (steps: FlatStep[]): Flat => ({
  id: 'f',
  name: 'F',
  address: '',
  notes: '',
  createdAt: '2026-01-01',
  rooms: [
    { id: 'r1', name: 'Living', categoryId: 'living', length: 4, width: 3, height: 3 }, // walls 42, floor 12
    { id: 'r2', name: 'Bath', categoryId: 'bath', length: 2, width: 2, height: 3 }, // walls 24, floor 4
  ],
  steps,
});

describe('rangeOf', () => {
  it('uses from when to is empty', () => {
    expect(rangeOf({ from: 5 })).toEqual({ min: 5, max: 5 });
    expect(rangeOf({ from: 5, to: null })).toEqual({ min: 5, max: 5 });
    expect(rangeOf({ from: 5, to: 8 })).toEqual({ min: 5, max: 8 });
  });
});

describe('estimateFlat', () => {
  it('computes quantity, cost and days per room', () => {
    const est = estimateFlat(flat([step('s1', 'paint')]), [paint]);
    // wall area 42 + 24 = 66
    expect(est.materials[0].qty).toBeCloseTo(66);
    expect(est.material).toEqual({ min: 660, max: 1320 });
    expect(est.worker).toEqual({ min: 330, max: 330 });
    expect(est.total).toEqual({ min: 990, max: 1650 });
    expect(est.days.min).toBeCloseTo(6.6);
  });

  it('auto scope limits a material to its room categories', () => {
    const est = estimateFlat(flat([step('s1', 'tiles')]), [tiles]);
    expect(est.materials[0].qty).toBeCloseTo(4.4); // only the bathroom floor × 1.1
  });

  it('honours manual overrides and step room scope', () => {
    const s = step('s1', 'paint');
    s.materials[0].overrides = { r1: 10 };
    s.roomIds = ['r1'];
    const est = estimateFlat(flat([s]), [paint]);
    expect(est.materials[0].qty).toBe(10);
  });

  it('overlaps independent steps and chains dependent ones', () => {
    const parallel = estimateFlat(flat([step('a', 'paint'), step('b', 'paint')]), [paint]);
    expect(parallel.days.min).toBeCloseTo(6.6);
    expect(parallel.sequentialDays.min).toBeCloseTo(13.2);

    const chained = estimateFlat(flat([step('a', 'paint'), step('b', 'paint', ['a'])]), [paint]);
    expect(chained.days.min).toBeCloseTo(13.2);
    expect(chained.steps[1].start.min).toBeCloseTo(6.6);
  });

  it('survives dependency cycles', () => {
    const est = estimateFlat(flat([step('a', 'paint', ['b']), step('b', 'paint', ['a'])]), [paint]);
    expect(Number.isFinite(est.days.max)).toBe(true);
  });
});

describe('units per day', () => {
  it('turns a rate into days, fastest rate giving the fewest days', () => {
    const byRate: Material = { ...paint, timeEntry: 'unitsPerDay', unitsPerDay: { from: 5, to: 10 }, daysPerUnit: { from: 99 } };
    const est = estimateFlat(flat([step('s1', 'paint')]), [byRate]);
    // 66 m² at 5–10 m²/day
    expect(est.days.min).toBeCloseTo(6.6);
    expect(est.days.max).toBeCloseTo(13.2);
  });

  it('treats a missing rate as no time', () => {
    const empty: Material = { ...paint, timeEntry: 'unitsPerDay', unitsPerDay: { from: 0 } };
    expect(estimateFlat(flat([step('s1', 'paint')]), [empty]).days).toEqual({ min: 0, max: 0 });
  });

  it('flips entered values both ways', () => {
    expect(flipRange({ from: 0.05, to: 0.1 })).toEqual({ from: 20, to: 10 });
    expect(flipRange({ from: 3, to: null })).toEqual({ from: 0.333, to: null });
    expect(flipRange({ from: 0 })).toEqual({ from: 0, to: undefined });
  });
});

describe('material components', () => {
  // 1 m² of tiles needs 0.5 bag of mix; 1 bag of mix needs 2 of cement and 0.1 m³ of sand.
  const cement: Material = { ...paint, id: 'cement', basis: 'manual', materialPrice: { from: 10 }, workerPrice: { from: 99 }, daysPerUnit: { from: 9 } };
  const sand: Material = { ...cement, id: 'sand', materialPrice: { from: 100, to: 200 } };
  const mix: Material = { ...cement, id: 'mix', materialPrice: { from: 0 }, components: [{ materialId: 'cement', qty: 2 }, { materialId: 'sand', qty: 0.1 }] };
  const tilesWithMix: Material = { ...tiles, components: [{ materialId: 'mix', qty: 0.5 }] };
  const all = [tilesWithMix, mix, cement, sand];

  it('adds the components material cost through every level, without their workmanship or time', () => {
    const plain = estimateFlat(flat([step('s1', 'tiles')]), [tiles]);
    const est = estimateFlat(flat([step('s1', 'tiles')]), all);
    // 4.4 m² → 2.2 bags of mix → 4.4 cement (44) + 0.22 m³ sand (22–44)
    expect(est.material.min - plain.material.min).toBeCloseTo(66);
    expect(est.material.max - plain.material.max).toBeCloseTo(88);
    expect(est.worker).toEqual(plain.worker);
    expect(est.days).toEqual(plain.days);

    const [mixEst] = est.materials[0].components;
    expect(mixEst.materialId).toBe('mix');
    expect(mixEst.qty).toBeCloseTo(2.2);
    expect(mixEst.components.map((c) => [c.materialId, +c.qty.toFixed(3)])).toEqual([['cement', 4.4], ['sand', 0.22]]);
  });

  it('merges components of the same material across rooms', () => {
    const everywhere = { ...tilesWithMix, roomCategoryIds: [] };
    const est = estimateFlat(flat([step('s1', 'tiles')]), [everywhere, mix, cement, sand]);
    expect(est.materials[0].components).toHaveLength(1);
    expect(est.materials[0].components[0].qty).toBeCloseTo((12 + 4) * 1.1 * 0.5);
  });

  it('groups the same material across steps and component levels in the shopping list', () => {
    // tiles in step s1 (2.2 mix → 4.4 cement), cement used directly in step s2 on all floors: 12 + 4 = 16
    const directCement = { ...cement, basis: 'floorArea' as const };
    const est = estimateFlat(flat([step('s1', 'tiles'), step('s2', 'cement')]), [tilesWithMix, mix, directCement, sand]);
    const c = est.purchases.find((p) => p.materialId === 'cement')!;
    expect(c.qty).toBeCloseTo(20.4);
    expect(c.material.min).toBeCloseTo(204);
    expect(c.sources.map((s) => [s.stepId, s.via.join('>'), +s.qty.toFixed(2)])).toEqual([
      ['s1', 'tiles>mix', 4.4],
      ['s2', '', 16],
    ]);
    // own costs add up to the flat's material total, so nothing is counted twice
    const sum = est.purchases.reduce((a, p) => a + p.material.max, 0);
    expect(sum).toBeCloseTo(est.material.max);
  });

  it('cuts cycles in the data', () => {
    const loop = { ...mix, components: [...mix.components, { materialId: 'tiles', qty: 1 }] };
    const est = estimateFlat(flat([step('s1', 'tiles')]), [tilesWithMix, loop, cement, sand]);
    expect(Number.isFinite(est.material.max)).toBe(true);
    expect(componentWouldCycle(all, 'cement', 'tiles')).toBe(true);
    expect(componentWouldCycle(all, 'tiles', 'cement')).toBe(false);
    expect(componentWouldCycle(all, 'mix', 'mix')).toBe(true);
  });
});

describe('wouldCycle', () => {
  it('detects indirect cycles', () => {
    const f = flat([step('a', 'paint'), step('b', 'paint', ['a']), step('c', 'paint', ['b'])]);
    expect(wouldCycle(f, 'a', 'c')).toBe(true);
    expect(wouldCycle(f, 'c', 'a')).toBe(false);
  });
});

describe('duplicateFlat', () => {
  it('remaps room and step ids', () => {
    const s = step('b', 'paint', ['a']);
    s.roomIds = ['r1'];
    s.materials[0].overrides = { r1: 3 };
    const copy = duplicateFlat(flat([step('a', 'paint'), s]), 'Copy');
    const [r1] = copy.rooms;
    expect(r1.id).not.toBe('r1');
    expect(copy.steps[1].roomIds).toEqual([r1.id]);
    expect(copy.steps[1].dependsOn).toEqual([copy.steps[0].id]);
    expect(copy.steps[1].materials[0].overrides).toEqual({ [r1.id]: 3 });
    expect(estimateFlat(copy, [paint]).total).toEqual(estimateFlat(flat([step('a', 'paint'), s]), [paint]).total);
  });
});

describe('daysBetween', () => {
  it('counts both ends', () => {
    expect(daysBetween('2026-01-01', '2026-01-10')).toBe(10);
    expect(daysBetween('2026-01-01', '2026-01-01')).toBe(1);
  });
});
