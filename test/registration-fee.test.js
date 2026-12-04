const test = require('node:test');
const assert = require('node:assert/strict');
const { registrationFeeStatus } = require('../src/registration-fee');

test('registration fee remains incomplete until the required amount is paid', () => {
  assert.deepEqual(registrationFeeStatus('250.00', '500.00'), {
    complete: false,
    remaining: '250.00'
  });
});

test('registration fee completion uses exact cents and does not report overpayment due', () => {
  assert.deepEqual(registrationFeeStatus('500.01', '500.00'), {
    complete: true,
    remaining: '0.00'
  });
});

test('zero registration fee is immediately complete', () => {
  assert.deepEqual(registrationFeeStatus('0.00', '0.00'), {
    complete: true,
    remaining: '0.00'
  });
});
