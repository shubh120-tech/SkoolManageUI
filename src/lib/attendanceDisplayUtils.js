/**
 * Normalize reporting API rows for profile / my-attendance UI.
 * Supports optional leaveDays / status from backends that track Present / Absent / Leave.
 */

export function monthRowAttendanceCounts(item) {
  const leave = Number(item.leaveDays ?? item.LeaveDays ?? 0) || 0;
  const present = Number(item.presentDays ?? item.PresentDays ?? 0) || 0;
  const total = Number(item.totalDays ?? item.TotalDays ?? 0) || 0;
  const explicitAbsent = item.absentDays ?? item.AbsentDays;
  let absent;
  if (explicitAbsent != null && !Number.isNaN(Number(explicitAbsent))) {
    absent = Number(explicitAbsent);
  } else if (total > 0) {
    absent = Math.max(0, total - present - leave);
  } else {
    absent = 0;
  }
  const pctRaw =
    item.percentage ??
    item.Percentage ??
    item.attendancePercentage ??
    item.AttendancePercentage;
  const pct =
    pctRaw != null && !Number.isNaN(Number(pctRaw))
      ? Number(pctRaw)
      : total > 0
        ? ((present + leave) / total) * 100
        : 0;
  return { present, leave, absent, total, pct };
}

/** @returns {{ label: string, className: string }} */
export function dayRecordToAttendanceDisplay(d) {
  const statusRaw = (d.status ?? d.Status ?? '').toString().trim();
  const statusLower = statusRaw.toLowerCase();
  const present =
    d.isPresent ?? d.IsPresent ?? d.present ?? d.Present ?? false;
  if (statusLower === 'leave') {
    return { label: 'Leave', className: 'text-blue-600 font-medium' };
  }
  if (statusLower === 'absent') {
    return { label: 'Absent', className: 'text-red-600 font-medium' };
  }
  if (statusLower === 'present') {
    return { label: 'Present', className: 'text-emerald-600 font-medium' };
  }
  if (present) {
    return { label: 'Present', className: 'text-emerald-600 font-medium' };
  }
  return { label: 'Absent', className: 'text-red-600 font-medium' };
}
