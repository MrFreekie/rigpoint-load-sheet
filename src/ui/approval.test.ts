import { describe, expect, it } from 'vitest';
import { calculateSheet } from '../engine/calculate';
import type { Row } from '../engine/types';
import { approvalBlockers, todayIso } from './approval';
import { currentHang, newShow, type EditorShow } from './editor';

const box = (kg: number, swl: number | null = null, qty = 1): Row & { key: string } => ({
  key: Math.random().toString(),
  note: null,
  item: `Box ${kg}`,
  length_m: null,
  qty,
  snapshot: { kg, per: 'each', swl_kg: swl },
});

function show(path1: Row[], approvedBy = 'J Smith', capacity: number | null = null): EditorShow {
  const s = newShow('v');
  const h = currentHang(s);
  return {
    ...s,
    job: { ...s.job, approved_by: approvedBy },
    hangs: [
      {
        ...h,
        point_capacity: { ...h.point_capacity, kg: capacity, source: 'Venue' },
        zones: { ...h.zones, path1: path1.map((r) => ({ ...r, key: Math.random().toString() })) },
      },
    ],
  };
}
const blockers = (s: EditorShow) => approvalBlockers(s, calculateSheet(currentHang(s), s.job.contingency));

describe('approvalBlockers', () => {
  it('a clean show with an approver can be approved', () => {
    expect(blockers(show([box(10, 100), box(50)]))).toEqual([]);
  });

  it('needs a name in Approved by', () => {
    expect(blockers(show([box(10, 100), box(50)], '  '))).toEqual(['nobody is named in Approved by']);
  });

  it('refuses while the data check fails', () => {
    expect(blockers(show([box(10, 100), box(50, null, 0)]))).toEqual(['the data check is not clear (MISSING DATA)']);
  });

  it('refuses while a component is OVER', () => {
    expect(blockers(show([box(10, 100), box(200)]))).toEqual(['a component is OVER its SWL / WLL']);
  });

  it('refuses while the point capacity is exceeded', () => {
    expect(blockers(show([box(100)], 'J Smith', 100))).toEqual(['the design load exceeds the stated point capacity']);
  });
});

describe('todayIso', () => {
  it('uses the local date, padded', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
