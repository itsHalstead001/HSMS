const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_ABSENCE_FINE_AMOUNT,
  attendanceStatusAllowsFinancialEntries,
  submittedAttendanceStatus
} = require('../src/attendance');

test('reads nested attendance fields with non-numeric member keys', () => {
  const attendance = {
    member_1: 'present',
    member_4: 'excused'
  };

  assert.equal(submittedAttendanceStatus({ attendance }, 1), 'present');
  assert.equal(submittedAttendanceStatus({ attendance }, 4), 'excused');
});

test('reads object-shaped and flat attendance field names', () => {
  assert.equal(
    submittedAttendanceStatus({ attendance: { 27: 'present' } }, 27),
    'present'
  );
  assert.equal(
    submittedAttendanceStatus({ 'attendance[28]': 'excused' }, 28),
    'excused'
  );
});

test('only present and excused members may enter meeting financial records', () => {
  assert.equal(attendanceStatusAllowsFinancialEntries('present'), true);
  assert.equal(attendanceStatusAllowsFinancialEntries('excused'), true);
  assert.equal(attendanceStatusAllowsFinancialEntries('absent'), false);
  assert.equal(attendanceStatusAllowsFinancialEntries('unmarked'), false);
  assert.equal(DEFAULT_ABSENCE_FINE_AMOUNT, '200.00');
});
