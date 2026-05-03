/**
 * Normalize monthly attendance rows from reporting API (student or staff).
 */
export function parseMonthlyAttendanceItems(apiRes) {
  if (apiRes?.success === false || apiRes?.Success === false) return [];
  const inner = apiRes?.data ?? apiRes?.Data ?? apiRes;
  const arr = inner?.items ?? inner?.Items;
  return Array.isArray(arr) ? arr : [];
}

/**
 * Single calendar month from a yearly monthly summary (`month` / `Month` = 1–12).
 * Returns null if that month is missing or has no working days.
 */
export function attendancePercentForCalendarMonth(items, month1to12) {
  if (!Array.isArray(items)) return null;
  const m = Number(month1to12);
  if (!Number.isFinite(m) || m < 1 || m > 12) return null;
  for (const item of items) {
    const im = Number(item.month ?? item.Month);
    if (im !== m) continue;
    const p = Number(item.presentDays ?? item.PresentDays ?? 0);
    const t = Number(item.totalDays ?? item.TotalDays ?? 0);
    if (t <= 0) return null;
    return (p / t) * 100;
  }
  return null;
}

/**
 * Full calendar year: sum(presentDays) / sum(totalDays) * 100 (months with totalDays > 0).
 */
export function yearWeightedAttendancePercent(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  let present = 0;
  let total = 0;
  for (const item of items) {
    const p = Number(item.presentDays ?? item.PresentDays ?? 0);
    const t = Number(item.totalDays ?? item.TotalDays ?? 0);
    if (t > 0) {
      present += p;
      total += t;
    }
  }
  if (total <= 0) return null;
  return (present / total) * 100;
}

/**
 * Build `"YYYY-M"` keys (M = 1–12) for every month from session start through end (inclusive).
 */
export function buildAcademicSessionMonthPlan(session) {
  const startRaw = session?.startDate ?? session?.StartDate;
  const endRaw = session?.endDate ?? session?.EndDate;
  if (!startRaw || !endRaw) {
    return { monthKeys: null, calendarYears: null, error: 'This session has no start or end date.' };
  }
  const start = new Date(startRaw);
  const end = new Date(endRaw);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { monthKeys: null, calendarYears: null, error: 'Invalid session dates.' };
  }
  if (end < start) {
    return { monthKeys: null, calendarYears: null, error: 'Session end date is before the start date.' };
  }
  const monthKeys = new Set();
  const cur = new Date(start.getFullYear(), start.getMonth(), 1);
  const endCap = new Date(end.getFullYear(), end.getMonth(), 1);
  while (cur <= endCap) {
    monthKeys.add(`${cur.getFullYear()}-${cur.getMonth() + 1}`);
    cur.setMonth(cur.getMonth() + 1);
  }
  if (monthKeys.size === 0) {
    return { monthKeys: null, calendarYears: null, error: 'No months found in the session range.' };
  }
  const calendarYears = new Set([...monthKeys].map((k) => Number(k.split('-')[0])));
  return { monthKeys, calendarYears, error: null };
}

/**
 * Weighted % over an academic session using one monthly summary per calendar year (API shape).
 * `summariesByCalendarYear`: { [calendarYear: number]: items[] }
 * `monthKeySet`: Set of "YYYY-M" included in the session.
 */
export function weightedAttendancePercentForSessionMonths(summariesByCalendarYear, monthKeySet) {
  if (!monthKeySet || monthKeySet.size === 0) return null;
  let present = 0;
  let total = 0;
  for (const y of Object.keys(summariesByCalendarYear)) {
    const yearNum = Number(y);
    if (!Number.isFinite(yearNum)) continue;
    const items = summariesByCalendarYear[y];
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const m = Number(item.month ?? item.Month);
      if (!Number.isFinite(m)) continue;
      const key = `${yearNum}-${m}`;
      if (!monthKeySet.has(key)) continue;
      const p = Number(item.presentDays ?? item.PresentDays ?? 0);
      const t = Number(item.totalDays ?? item.TotalDays ?? 0);
      if (t > 0) {
        present += p;
        total += t;
      }
    }
  }
  if (total <= 0) return null;
  return (present / total) * 100;
}

export async function mapInBatches(items, batchSize, mapper) {
  const out = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const part = await Promise.all(chunk.map((item, j) => mapper(item, i + j)));
    out.push(...part);
  }
  return out;
}
