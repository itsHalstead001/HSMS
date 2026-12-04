const test = require('node:test');
const assert = require('node:assert/strict');
const { nextExpenseApprovalState } = require('../src/subgroup-expense');

test('expense approval requires both designated group officials in either order', () => {
  const afterChair = nextExpenseApprovalState('chairperson', false, false);
  assert.deepEqual(afterChair, {
    chairpersonApproved: true,
    financialSecretaryApproved: false,
    complete: false
  });
  assert.equal(
    nextExpenseApprovalState('financial_secretary', true, false).complete,
    true
  );
  assert.equal(
    nextExpenseApprovalState('chairperson', false, true).complete,
    true
  );
});

test('expense approver role is restricted to the Chairperson and Financial Secretary', () => {
  assert.throws(
    () => nextExpenseApprovalState('treasurer', false, false),
    /Only the Chairperson and Financial Secretary/
  );
});
