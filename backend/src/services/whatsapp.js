export function normalizeWhatsAppPhone(mobile) {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppLink(mobile, message) {
  const phone = normalizeWhatsAppPhone(mobile);
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(String(message || '').trim())}`;
}

export function registrationSubmittedMessage({ fullName, academyId, branchName }) {
  return (
    `Namaste ${fullName}! Your registration at Rock Rajesh Academy (${branchName} Branch) is received. ` +
    `Your Academy ID is ${academyId}. Our admin will review and activate your account shortly.`
  );
}

export function admissionApprovedMessage({ fullName, academyId, branchName, courses = [], feeAmount = null }) {
  const courseStr = courses.length ? courses.join(', ') : 'Performing Arts';
  const feeNote = feeAmount != null ? ` Monthly fee plan: Rs.${feeAmount}.` : '';
  return (
    `Congratulations ${fullName}! Your admission at Rock Rajesh Academy (${branchName} Branch) is APPROVED. ` +
    `Academy ID: ${academyId} | Enrolled Courses: ${courseStr}.${feeNote} Welcome to our academy family!`
  );
}

export function feeReminderMessage({ fullName, academyId, clearedPeriods = [], pendingPeriods = [], totalDue = 0 }) {
  const clearedText = clearedPeriods.length ? `Cleared: ${clearedPeriods.join(', ')}` : 'No prior cleared months';
  const pendingText = pendingPeriods.length
    ? `Pending: ${pendingPeriods.join(', ')} (${pendingPeriods.length} Month${pendingPeriods.length > 1 ? 's' : ''} / Rs.${totalDue})`
    : 'All cycles cleared';
  return (
    `Rock Rajesh Academy Fee Reminder — ${fullName} (${academyId}). ` +
    `${clearedText} | ${pendingText}. Please clear dues at your branch office. Thank you!`
  );
}

export function paymentReceiptMessage({ fullName, academyId, periodLabel, amountPaid, receiptNumber, remainingBalance = 0 }) {
  const statusNote =
    Number(remainingBalance) > 0
      ? `Status: PARTIAL (Remaining Balance: Rs.${remainingBalance}).`
      : 'Status: CLEARED.';
  return (
    `Rock Rajesh Academy Fee Receipt: Received Rs.${amountPaid} from ${fullName} (${academyId}) ` +
    `for ${periodLabel}. Receipt No: ${receiptNumber}. ${statusNote} Thank you!`
  );
}

export function customAnnouncementMessage({ fullName, academyId, text }) {
  return `Rock Rajesh Academy Update for ${fullName} (${academyId}): ${text}`;
}
