function nextExpenseApprovalState(role, chairpersonApproved, financialSecretaryApproved) {
  const approvals = {
    chairpersonApproved: Boolean(chairpersonApproved),
    financialSecretaryApproved: Boolean(financialSecretaryApproved)
  };
  if (role === 'chairperson') approvals.chairpersonApproved = true;
  else if (role === 'financial_secretary') approvals.financialSecretaryApproved = true;
  else throw new Error('Only the Chairperson and Financial Secretary can approve subgroup expenses.');
  return {
    ...approvals,
    complete: approvals.chairpersonApproved && approvals.financialSecretaryApproved
  };
}

module.exports = { nextExpenseApprovalState };
