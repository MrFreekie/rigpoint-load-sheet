// Display formatting. Rounding happens here, never in the engine.

import type { Light, Per } from '../engine/types';

const kg2 = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const kg0 = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const pct1 = new Intl.NumberFormat('en-GB', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const raw = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 6 });

/** Weight: 2 decimal places with grouping, e.g. "1,234.56 kg". */
export function formatKg(kg: number): string {
  return `${kg2.format(kg)} kg`;
}

/** SWL / WLL: no decimals, e.g. "1,000 kg". */
export function formatSwl(kg: number): string {
  return `${kg0.format(kg)} kg`;
}

/** Utilisation: 1 decimal place, e.g. "46.7%". */
export function formatPct(fraction: number): string {
  return pct1.format(fraction);
}

/** A stored library value exactly as recorded (no display rounding), e.g. "0.6955 kg/m". */
export function formatSpecKg(kg: number, per: Per): string {
  return `${raw.format(kg)} ${per === 'm' ? 'kg/m' : 'kg'}`;
}

/** ISO date (yyyy-mm-dd) to dd/mm/yyyy. Parsed as text so time zones cannot shift it. */
export function formatDate(iso: string | null): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** A moment (ms since epoch) as local date and time, e.g. "29/10/2026 00:30". */
export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const LIGHT_WORDS: Record<Light, string> = { ok: 'OK', check: 'CHECK', over: 'OVER' };

/**
 * Shown beside the totals, point loads and governing light when the data check fails:
 * a row adds nothing, so those figures are understated and an OK or CHECK light may be too low.
 */
export const PROVISIONAL = 'PROVISIONAL';
export const PROVISIONAL_NOTE = 'PROVISIONAL – data is missing, so the totals and loads on this sheet are understated.';
export const PROVISIONAL_LIGHT_NOTE = 'PROVISIONAL – data is missing, so the percentages may be too low.';

/** The word for a light as spoken, marked provisional when the data check fails. An OVER stays OVER: missing data only adds load. */
export function lightWord(light: Light, provisional = false): string {
  return provisional && light !== 'over' ? `${LIGHT_WORDS[light]} – ${PROVISIONAL}` : LIGHT_WORDS[light];
}

/** CSS suffix for a light: a provisional OK or CHECK is shown neutral, not green or amber. */
export function lightClass(light: Light | null, provisional = false): string {
  if (!light) return 'none';
  return provisional && light !== 'over' ? 'provisional' : light;
}

/** Contingency fraction as a percentage number for editing, without float noise (0.07 → 7). */
export function contingencyToPercent(fraction: number): number {
  return Number((fraction * 100).toFixed(6));
}

/**
 * File name: "<Job> - <Hang>.loadsheet.json" with characters illegal in file names removed.
 * A revision, when there is one, is added ("… - Rev B.loadsheet.json") so each revision
 * is saved under its own name and the earlier file stays untouched.
 */
export function showFileName(job: string, hang: string, revision = ''): string {
  const clean = (s: string) =>
    s
      .replace(/[<>:"/\\|?*]/g, '')
      .replace(/\p{Cc}/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[. ]+$/, '');
  const parts = [clean(job), clean(hang)].filter(Boolean);
  const rev = clean(revision);
  return `${parts.length ? parts.join(' - ') : 'Untitled'}${rev ? ` - Rev ${rev}` : ''}.loadsheet.json`;
}
