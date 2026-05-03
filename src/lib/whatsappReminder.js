/**
 * Build digits-only phone for https://wa.me/{digits} (no +).
 * 10-digit numbers are treated as India (prefix 91).
 */
export function normalizePhoneForWhatsApp(raw) {
  if (raw == null) return '';
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppUrl(phoneDigits, message) {
  const base = `https://wa.me/${phoneDigits}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

/**
 * Prefilled parent message for fee reminders (WhatsApp "Basic" / wa.me).
 */
export function buildFeePendingReminderText({
  studentName,
  admissionNo,
  classLabel,
  sectionLabel,
  sessionLabel,
  pendingFormatted,
  schoolName,
}) {
  const school = (schoolName && String(schoolName).trim()) || 'School';
  const name = studentName || 'Student';
  const adm = admissionNo || '—';
  const cls = classLabel || '—';
  const sec = sectionLabel || '—';
  const sess = sessionLabel || '—';
  const amt = pendingFormatted || '—';
  return (
    `Dear Parent,\n\n` +
    `This is a gentle reminder regarding school fees for *${name}* (Admission: ${adm}).\n` +
    `Class: ${cls} - ${sec}\n` +
    `Session: ${sess}\n` +
    `Pending amount: *${amt}*\n\n` +
    `Please arrange payment at your earliest convenience. For queries, contact the school office.\n\n` +
    `— ${school}`
  );
}

/** Parent alert: student attendance below threshold (academic session). */
export function buildStudentLowAttendanceWhatsAppText({
  studentName,
  admissionNo,
  classSectionLabel,
  sessionLabel,
  attendancePercent,
  thresholdPercent,
  schoolName,
}) {
  const school = (schoolName && String(schoolName).trim()) || 'School';
  const name = studentName || 'Student';
  const adm = admissionNo || '—';
  const cls = classSectionLabel || '—';
  const sess = (sessionLabel && String(sessionLabel).trim()) || 'the current academic session';
  const pct =
    attendancePercent != null && !Number.isNaN(Number(attendancePercent))
      ? Number(attendancePercent).toFixed(1)
      : '—';
  const thr =
    thresholdPercent != null && !Number.isNaN(Number(thresholdPercent))
      ? Number(thresholdPercent).toFixed(0)
      : '—';
  return (
    `Dear Parent,\n\n` +
    `This is regarding *${name}*'s attendance at ${school} (Admission: ${adm}, ${cls}).\n\n` +
    `For academic session *${sess}*, overall attendance is *${pct}%*, which is *below* the school's ${thr}% guideline.\n\n` +
    `Please ensure regular attendance and contact the school office if you need support.\n\n` +
    `— ${school}`
  );
}

/** Parent alert: one calendar month below threshold. */
export function buildStudentMonthlyLowAttendanceWhatsAppText({
  studentName,
  admissionNo,
  classSectionLabel,
  periodLabel,
  attendancePercent,
  thresholdPercent,
  schoolName,
}) {
  const school = (schoolName && String(schoolName).trim()) || 'School';
  const name = studentName || 'Student';
  const adm = admissionNo || '—';
  const cls = classSectionLabel || '—';
  const period = (periodLabel && String(periodLabel).trim()) || 'the selected month';
  const pct =
    attendancePercent != null && !Number.isNaN(Number(attendancePercent))
      ? Number(attendancePercent).toFixed(1)
      : '—';
  const thr =
    thresholdPercent != null && !Number.isNaN(Number(thresholdPercent))
      ? Number(thresholdPercent).toFixed(0)
      : '—';
  return (
    `Dear Parent,\n\n` +
    `This is regarding *${name}*'s attendance at ${school} (Admission: ${adm}, ${cls}).\n\n` +
    `For *${period}*, attendance is *${pct}%*, which is *below* the school's ${thr}% guideline.\n\n` +
    `Please ensure regular attendance and contact the school office if you need support.\n\n` +
    `— ${school}`
  );
}

/** Staff/teacher self alert: own attendance below threshold (academic session). */
export function buildStaffLowAttendanceWhatsAppText({
  staffName,
  staffCode,
  sessionLabel,
  attendancePercent,
  thresholdPercent,
  schoolName,
}) {
  const school = (schoolName && String(schoolName).trim()) || 'School';
  const name = staffName || 'Staff member';
  const code = staffCode ? ` (${staffCode})` : '';
  const sess = (sessionLabel && String(sessionLabel).trim()) || 'the current academic session';
  const pct =
    attendancePercent != null && !Number.isNaN(Number(attendancePercent))
      ? Number(attendancePercent).toFixed(1)
      : '—';
  const thr =
    thresholdPercent != null && !Number.isNaN(Number(thresholdPercent))
      ? Number(thresholdPercent).toFixed(0)
      : '—';
  return (
    `Dear ${name}${code},\n\n` +
    `Your attendance for academic session *${sess}* is *${pct}%*, which is below the school's *${thr}%* guideline.\n\n` +
    `Please contact the administration office to discuss.\n\n` +
    `— ${school}`
  );
}

/** Staff/teacher: one calendar month below threshold. */
export function buildStaffMonthlyLowAttendanceWhatsAppText({
  staffName,
  staffCode,
  periodLabel,
  attendancePercent,
  thresholdPercent,
  schoolName,
}) {
  const school = (schoolName && String(schoolName).trim()) || 'School';
  const name = staffName || 'Staff member';
  const code = staffCode ? ` (${staffCode})` : '';
  const period = (periodLabel && String(periodLabel).trim()) || 'the selected month';
  const pct =
    attendancePercent != null && !Number.isNaN(Number(attendancePercent))
      ? Number(attendancePercent).toFixed(1)
      : '—';
  const thr =
    thresholdPercent != null && !Number.isNaN(Number(thresholdPercent))
      ? Number(thresholdPercent).toFixed(0)
      : '—';
  return (
    `Dear ${name}${code},\n\n` +
    `Your attendance for *${period}* is *${pct}%*, which is below the school's *${thr}%* guideline.\n\n` +
    `Please contact the administration office to discuss.\n\n` +
    `— ${school}`
  );
}

/**
 * Gentle reminder to school admin (portal Leave requests).
 * @param {'pending_approval'|'withdraw_pending'} reminderKind
 */
export function buildLeaveAdminReminderWhatsAppText({
  reminderKind,
  applicantName,
  fromYmd,
  toYmd,
  leaveType,
  schoolName,
  requestId,
}) {
  const school = (schoolName && String(schoolName).trim()) || 'School';
  const name = applicantName || 'Staff';
  const from = String(fromYmd || '').split('T')[0];
  const to = String(toYmd || '').split('T')[0];
  const dates = from && to && from === to ? from : `${from || '—'} to ${to || '—'}`;
  const type = leaveType || 'Leave';
  const idLine = requestId ? `\nReference: ${requestId}` : '';
  if (reminderKind === 'withdraw_pending') {
    return (
      `Dear Admin,\n\n` +
      `Reminder: *${name}* (${school}) has a *pending leave withdraw* to review in the school app under *Leave requests*.${idLine}\n\n` +
      `*${type}* | ${dates}\n\nThank you.`
    );
  }
  return (
    `Dear Admin,\n\n` +
    `Reminder: *${name}* (${school}) has a *pending leave request* to approve in the school app under *Leave requests*.${idLine}\n\n` +
    `*${type}* | ${dates}\n\nThank you.`
  );
}

export function buildLeaveAdminReminderEmailSubject({ reminderKind, schoolName }) {
  const school = (schoolName && String(schoolName).trim()) || 'School';
  if (reminderKind === 'withdraw_pending') {
    return `Reminder: Pending leave withdraw — ${school}`;
  }
  return `Reminder: Pending leave request — ${school}`;
}

/** Plain-text email body (same wording as WhatsApp without emphasis markers). */
export function buildLeaveAdminReminderEmailBody(params) {
  const t = buildLeaveAdminReminderWhatsAppText(params);
  return t.replace(/\*/g, '');
}

/**
 * @param {string} email
 * @param {string} subject
 * @param {string} body
 */
export function buildMailtoHref(email, subject, body) {
  const e = String(email || '').trim();
  if (!e) return '';
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const q = params.toString();
  return `mailto:${e}${q ? `?${q}` : ''}`;
}
