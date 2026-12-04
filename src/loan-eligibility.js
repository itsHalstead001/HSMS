const { toCents, fromCents } = require('./meeting-cashbook');

function maximumLoanCents(savings) {
  return toCents(savings) * 3;
}

function loanAmountWithinSavingsLimit(amount, savings) {
  return toCents(amount) <= maximumLoanCents(savings);
}

function formattedMaximumLoan(savings) {
  return fromCents(maximumLoanCents(savings));
}

module.exports = {
  maximumLoanCents,
  loanAmountWithinSavingsLimit,
  formattedMaximumLoan
};
