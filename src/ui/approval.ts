// When a show may be marked Approved. Pure: values in, values out.

import type { HangResult } from '../engine/types';
import type { EditorShow } from './editor';

/**
 * Reasons the show cannot be Approved, in plain words; empty when it can.
 * Approval needs a clear data check, nothing OVER, the point capacity not exceeded
 * and a name in "Approved by".
 */
export function approvalBlockers(show: EditorShow, result: HangResult): string[] {
  const reasons: string[] = [];
  if (!result.data_ok) reasons.push('the data check is not clear (MISSING DATA)');
  if (result.checks.some((c) => c.light === 'over')) reasons.push('a component is OVER its SWL / WLL');
  if (result.point_used !== null && result.point_used > 1) {
    reasons.push('the design load exceeds the stated point capacity');
  }
  if (!show.job.approved_by?.trim()) reasons.push('nobody is named in Approved by');
  return reasons;
}

/** Today as yyyy-mm-dd in the user's own time zone. */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
