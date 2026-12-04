const { toCents, fromCents } = require('./meeting-cashbook');

function registrationFeeStatus(paid, due) {
  const paidCents = toCents(paid);
  const dueCents = toCents(due);
  return {
    complete: paidCents >= dueCents,
    remaining: fromCents(Math.max(0, dueCents - paidCents))
  };
}

module.exports = { registrationFeeStatus };
