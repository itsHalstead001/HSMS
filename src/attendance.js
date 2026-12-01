const DEFAULT_ABSENCE_FINE_AMOUNT = '200.00';

function submittedAttendanceStatus(body, memberId) {
  const attendance = body && body.attendance;
  if (attendance && typeof attendance === 'object') {
    const prefixedValue = attendance[`member_${memberId}`];
    if (prefixedValue !== undefined) return prefixedValue;
    const nestedValue = attendance[String(memberId)];
    if (nestedValue !== undefined) return nestedValue;
  }
  return body && body[`attendance[${memberId}]`];
}

function attendanceStatusAllowsFinancialEntries(status) {
  return status === 'present' || status === 'excused';
}

module.exports = {
  DEFAULT_ABSENCE_FINE_AMOUNT,
  attendanceStatusAllowsFinancialEntries,
  submittedAttendanceStatus
};
