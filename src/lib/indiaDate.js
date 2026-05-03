/**
 * Calendar dates in India (IST) for attendance / leave rules aligned with the API.
 */

const indiaYmdFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getIndiaTodayYmd() {
  return indiaYmdFormatter.format(new Date());
}

/** YYYY-MM-DD for a JS Date in India (IST) calendar. */
export function formatDateToIndiaYmd(date) {
  if (!date || !(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  return indiaYmdFormatter.format(date);
}

/** @returns {number} -1 | 0 | 1 */
export function compareYmd(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Inclusive range of YYYY-MM-DD strings (uses UTC date parts to avoid local TZ drift). */
export function eachYmdInRange(fromYmd, toYmd) {
  const out = [];
  const [fy, fm, fd] = String(fromYmd).split('T')[0].split('-').map(Number);
  const [ty, tm, td] = String(toYmd).split('T')[0].split('-').map(Number);
  let t = Date.UTC(fy, fm - 1, fd);
  const end = Date.UTC(ty, tm - 1, td);
  while (t <= end) {
    const d = new Date(t);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    out.push(`${y}-${m}-${day}`);
    t += 86400000;
  }
  return out;
}

/** True if `dateYmd` is strictly before today's calendar date in India. */
export function isIndiaPastDate(dateYmd) {
  return compareYmd(String(dateYmd).split('T')[0], getIndiaTodayYmd()) < 0;
}

/**
 * Approved-leave withdraw: allowed only while the first leave day has not passed in India (today <= from date).
 * Matches API rule on `from_date >= TodayIndia`.
 */
export function canRequestLeaveWithdrawIndia(fromYmdOrIso) {
  const fromYmd = String(fromYmdOrIso ?? '').split('T')[0];
  if (!fromYmd || fromYmd.length < 8) return false;
  return compareYmd(getIndiaTodayYmd(), fromYmd) <= 0;
}
