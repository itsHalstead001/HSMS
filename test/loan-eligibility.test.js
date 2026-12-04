const test = require('node:test');
const assert = require('node:assert/strict');
const {
  maximumLoanCents,
  loanAmountWithinSavingsLimit,
  formattedMaximumLoan
} = require('../src/loan-eligibility');

test('loan eligibility uses three times the selected account savings in cents', () => {
  assert.equal(maximumLoanCents('125.50'), 37650);
  assert.equal(formattedMaximumLoan('125.50'), '376.50');
  assert.equal(loanAmountWithinSavingsLimit('376.50', '125.50'), true);
  assert.equal(loanAmountWithinSavingsLimit('376.51', '125.50'), false);
  assert.equal(loanAmountWithinSavingsLimit('0.01', '0.00'), false);
});
