/**
 * The simulation compresses one quarter into five briefs ("checkpoints").
 * Internally a session still counts checkpoints 1–5 (the `day` column in D1),
 * but every checkpoint stands for a week of story time, so slow-moving signals
 * (onboarding, skill transfer, team climate) get the weeks they need to develop.
 */
export interface Checkpoint {
  index: number;
  week: number;
  date: string; // ISO date (Monday of that week)
  dateLabel: string;
  theme: string;
}

export const QUARTER_WEEKS = 12;
export const CHECKPOINT_COUNT = 5;

export const CHECKPOINTS: Checkpoint[] = [
  { index: 1, week: 1, date: "2026-12-07", dateLabel: "Mon 7 Dec 2026", theme: "Where the quarter starts" },
  { index: 2, week: 3, date: "2026-12-21", dateLabel: "Mon 21 Dec 2026", theme: "Before the holiday break" },
  { index: 3, week: 6, date: "2027-01-11", dateLabel: "Mon 11 Jan 2027", theme: "Calibration and board numbers" },
  { index: 4, week: 9, date: "2027-02-01", dateLabel: "Mon 1 Feb 2027", theme: "Team climate and skills" },
  { index: 5, week: 12, date: "2027-02-22", dateLabel: "Mon 22 Feb 2027", theme: "Quarter review" },
];

export function getCheckpoint(index: number): Checkpoint {
  const i = Math.min(CHECKPOINT_COUNT, Math.max(1, Math.round(index || 1)));
  return CHECKPOINTS[i - 1];
}

export function weekOfCheckpoint(index: number): number {
  return getCheckpoint(index).week;
}

export function checkpointLabel(index: number): string {
  const cp = getCheckpoint(index);
  return `Week ${cp.week} of ${QUARTER_WEEKS} · ${cp.dateLabel}`;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Monday of a given quarter week (week 1 = 7 Dec 2026; week 0 and below are the weeks before). */
export function dateOfWeek(week: number): string {
  return addDays(CHECKPOINTS[0].date, (week - 1) * 7);
}

export function formatShortDate(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
