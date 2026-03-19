'use strict';

const MONTH_END = new Date('2025-03-31T23:59:59.999Z');
const MONTH_START = new Date('2025-03-01T00:00:00.000Z');
const ROUNDING_THRESHOLD = 1; // delta must be < 1 to be rounding

/**
 * Build a Map<transaction_id, transaction> for O(1) lookup.
 * @param {Object[]} transactions
 * @returns {Map<string, Object>}
 */
function indexTransactions(transactions) {
  const map = new Map();
  for (const txn of transactions) {
    map.set(txn.transaction_id, txn);
  }
  return map;
}

/**
 * Build a Map<transaction_ref, Settlement[]> — array to detect duplicates.
 * @param {Object[]} settlements
 * @returns {Map<string, Object[]>}
 */
function indexSettlements(settlements) {
  const map = new Map();
  for (const s of settlements) {
    const ref = s.transaction_ref;
    if (!map.has(ref)) map.set(ref, []);
    map.get(ref).push(s);
  }
  return map;
}

/**
 * Main reconciliation function.
 * @param {Object[]} transactions
 * @param {Object[]} settlements
 * @returns {ReconciliationResult}
 */
function reconcile(transactions, settlements) {
  const txnIndex = indexTransactions(transactions);
  const setIndex = indexSettlements(settlements);

  const matched = [];
  const issues = {
    nextMonthSettlement: [],
    roundingDifference:  [],
    duplicateSettlement: [],
    orphanRefund:        [],
  };
  const unmatched = {
    transactions: [],
    settlements:  [],
  };

  const handledRefs = new Set();

  // --- Pass 1: iterate every transaction ---
  for (const txn of transactions) {
    const id = txn.transaction_id;
    const txnAmount = parseFloat(txn.amount);
    const settlementGroup = setIndex.get(id);

    if (!settlementGroup) {
      unmatched.transactions.push({ transaction: txn });
      continue;
    }

    handledRefs.add(id);

    // GAP-3: Duplicate settlement entries
    if (settlementGroup.length > 1) {
      issues.duplicateSettlement.push({
        transaction: txn,
        settlements: settlementGroup,
        description: `${settlementGroup.length} settlement entries found for transaction ${id}`,
      });
      continue;
    }

    const s = settlementGroup[0];
    const setAmount = parseFloat(s.amount);
    const setDate = new Date(s.settlement_date);

    // GAP-4: Orphan refund — negative settlement matching a transaction
    if (setAmount < 0) {
      issues.orphanRefund.push({
        settlement: s,
        transaction: txn,
        description: `Negative settlement amount (₹${setAmount}) for transaction ${id}`,
      });
      continue;
    }

    // GAP-1: Next-month settlement
    if (setDate > MONTH_END) {
      issues.nextMonthSettlement.push({
        transaction: txn,
        settlement: s,
        description: `Settlement date ${s.settlement_date} is after month-end (2025-03-31)`,
      });
      continue;
    }

    // GAP-2: Rounding difference
    const delta = Math.abs(txnAmount - setAmount);
    if (delta > 0 && delta < ROUNDING_THRESHOLD) {
      issues.roundingDifference.push({
        transaction: txn,
        settlement: s,
        delta,
        description: `Amount mismatch: txn ₹${txnAmount} vs settlement ₹${setAmount} (delta ₹${delta.toFixed(2)})`,
      });
      continue;
    }

    // Full match
    matched.push({ transaction: txn, settlement: s });
  }

  // --- Pass 2: settlements with no matching transaction ---
  for (const [ref, group] of setIndex.entries()) {
    if (handledRefs.has(ref)) continue;
    for (const s of group) {
      const setAmount = parseFloat(s.amount);
      if (setAmount < 0) {
        // GAP-4: Orphan refund — no transaction at all
        issues.orphanRefund.push({
          settlement: s,
          transaction: null,
          description: `Refund settlement with no matching transaction (ref: ${ref})`,
        });
      } else {
        unmatched.settlements.push({ settlement: s });
      }
    }
  }

  // --- Summary ---
  const roundingDelta = issues.roundingDifference.reduce((sum, i) => sum + i.delta, 0);
  const totalAmountTransactions = transactions.reduce((sum, t) => sum + parseFloat(t.amount), 0);
  const totalAmountSettlements  = settlements.reduce((sum, s) => sum + parseFloat(s.amount), 0);
  const totalIssues =
    issues.nextMonthSettlement.length +
    issues.roundingDifference.length +
    issues.duplicateSettlement.length +
    issues.orphanRefund.length;

  const summary = {
    totalTransactions:      transactions.length,
    totalSettlements:       settlements.length,
    matched:                matched.length,
    unmatchedTransactions:  unmatched.transactions.length,
    unmatchedSettlements:   unmatched.settlements.length,
    totalIssues,
    totalAmountTransactions: +totalAmountTransactions.toFixed(2),
    totalAmountSettlements:  +totalAmountSettlements.toFixed(2),
    roundingDelta:           +roundingDelta.toFixed(2),
  };

  return { matched, issues, unmatched, summary };
}

module.exports = { reconcile, indexTransactions, indexSettlements };
