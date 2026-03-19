'use strict';

const fs = require('fs');

function fmt(amount) {
  return `₹${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function line(char = '-', len = 60) {
  return char.repeat(len);
}

function buildReport(result) {
  const { matched, issues, unmatched, summary } = result;
  const lines = [];

  lines.push(line('='));
  lines.push('  PAYMENTS RECONCILIATION REPORT');
  lines.push(`  Period : March 2025   |   Run date: ${new Date().toISOString().slice(0, 10)}`);
  lines.push(line('='));
  lines.push('');

  // --- Summary ---
  lines.push('SUMMARY');
  lines.push(line());
  lines.push(`  Total Transactions      : ${summary.totalTransactions}`);
  lines.push(`  Total Settlements       : ${summary.totalSettlements}`);
  lines.push(`  Matched                 : ${summary.matched}`);
  lines.push(`  Unmatched Transactions  : ${summary.unmatchedTransactions}`);
  lines.push(`  Unmatched Settlements   : ${summary.unmatchedSettlements}`);
  lines.push(`  Issues Found            : ${summary.totalIssues}`);
  lines.push('');
  lines.push(`  Total Txn Amount        : ${fmt(summary.totalAmountTransactions)}`);
  lines.push(`  Total Settlement Amount : ${fmt(summary.totalAmountSettlements)}`);
  lines.push(`  Aggregate Rounding Gap  : ${fmt(summary.roundingDelta)}`);
  lines.push('');

  // --- GAP-1 ---
  lines.push('ISSUE BREAKDOWN');
  lines.push(line());
  lines.push('');
  lines.push(`[GAP-1] NEXT-MONTH SETTLEMENT (${issues.nextMonthSettlement.length} record(s))`);
  if (issues.nextMonthSettlement.length === 0) {
    lines.push('  None');
  } else {
    for (const i of issues.nextMonthSettlement) {
      const t = i.transaction;
      lines.push(`  ${t.transaction_id} | ${t.customer_name} | ${fmt(t.amount)} | Txn: ${t.transaction_date} | Settled: ${i.settlement.settlement_date}`);
    }
  }
  lines.push('');

  // --- GAP-2 ---
  lines.push(`[GAP-2] ROUNDING DIFFERENCE (${issues.roundingDifference.length} record(s))`);
  if (issues.roundingDifference.length === 0) {
    lines.push('  None');
  } else {
    for (const i of issues.roundingDifference) {
      const t = i.transaction;
      lines.push(`  ${t.transaction_id} | ${t.customer_name} | Txn: ${fmt(t.amount)} | Settled: ${fmt(i.settlement.amount)} | Delta: ${fmt(i.delta)}`);
    }
    lines.push(`  Aggregate rounding delta: ${fmt(summary.roundingDelta)}`);
  }
  lines.push('');

  // --- GAP-3 ---
  lines.push(`[GAP-3] DUPLICATE SETTLEMENT (${issues.duplicateSettlement.length} transaction(s))`);
  if (issues.duplicateSettlement.length === 0) {
    lines.push('  None');
  } else {
    for (const i of issues.duplicateSettlement) {
      const t = i.transaction;
      const ids = i.settlements.map(s => s.settlement_id).join(' + ');
      lines.push(`  ${t.transaction_id} | ${t.customer_name} | ${fmt(t.amount)} | Settlements: ${ids}`);
    }
  }
  lines.push('');

  // --- GAP-4 ---
  lines.push(`[GAP-4] ORPHAN REFUND (${issues.orphanRefund.length} record(s))`);
  if (issues.orphanRefund.length === 0) {
    lines.push('  None');
  } else {
    for (const i of issues.orphanRefund) {
      const s = i.settlement;
      const txnInfo = i.transaction ? i.transaction.transaction_id : 'NO MATCHING TRANSACTION';
      lines.push(`  ${s.settlement_id} | Ref: ${s.transaction_ref} | ${fmt(s.amount)} | ${txnInfo}`);
    }
  }
  lines.push('');

  // --- Unmatched ---
  if (unmatched.transactions.length > 0) {
    lines.push(`UNMATCHED TRANSACTIONS (${unmatched.transactions.length})`);
    lines.push(line());
    for (const u of unmatched.transactions) {
      const t = u.transaction;
      lines.push(`  ${t.transaction_id} | ${t.customer_name} | ${fmt(t.amount)} | ${t.transaction_date}`);
    }
    lines.push('');
  }

  if (unmatched.settlements.length > 0) {
    lines.push(`UNMATCHED SETTLEMENTS (${unmatched.settlements.length})`);
    lines.push(line());
    for (const u of unmatched.settlements) {
      const s = u.settlement;
      lines.push(`  ${s.settlement_id} | Ref: ${s.transaction_ref} | ${fmt(s.amount)} | ${s.settlement_date}`);
    }
    lines.push('');
  }

  lines.push(line('='));
  lines.push(summary.totalIssues === 0
    ? '  RESULT: CLEAN — all transactions reconciled'
    : `  RESULT: ${summary.totalIssues} ISSUE(S) FOUND — review required`);
  lines.push(line('='));

  return lines.join('\n');
}

function printReport(result) {
  console.log(buildReport(result));
}

function writeReport(result, filePath) {
  fs.writeFileSync(filePath, buildReport(result), 'utf8');
}

module.exports = { buildReport, printReport, writeReport };
