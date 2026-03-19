'use strict';

const { parse } = require('csv-parse/sync');
const fs = require('fs');
const path = require('path');

const { reconcile } = require('../src/reconciler');
const { printReport, writeReport } = require('../src/report');

const DATA_DIR   = path.join(__dirname, '..', 'data');
const REPORT_OUT = path.join(__dirname, '..', 'reconciliation_report.txt');

function readCSV(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  const content = fs.readFileSync(filePath, 'utf8');
  return parse(content, { columns: true, skip_empty_lines: true, trim: true });
}

function validateTransactions(rows) {
  const required = ['transaction_id', 'customer_name', 'amount', 'currency', 'transaction_date', 'status'];
  const missing = required.filter(c => !Object.keys(rows[0] || {}).includes(c));
  if (missing.length) throw new Error(`transactions.csv missing columns: ${missing.join(', ')}`);
}

function validateSettlements(rows) {
  const required = ['settlement_id', 'transaction_ref', 'amount', 'currency', 'settlement_date', 'bank_reference'];
  const missing = required.filter(c => !Object.keys(rows[0] || {}).includes(c));
  if (missing.length) throw new Error(`settlements.csv missing columns: ${missing.join(', ')}`);
}

(function main() {
  const txnFile = process.argv[2] || path.join(DATA_DIR, 'transactions.csv');
  const setFile = process.argv[3] || path.join(DATA_DIR, 'settlements.csv');

  console.log(`Reading transactions : ${txnFile}`);
  console.log(`Reading settlements  : ${setFile}`);
  console.log('');

  const transactions = readCSV(txnFile);
  const settlements  = readCSV(setFile);

  if (transactions.length > 0) validateTransactions(transactions);
  if (settlements.length > 0)  validateSettlements(settlements);

  const result = reconcile(transactions, settlements);

  printReport(result);
  writeReport(result, REPORT_OUT);
  console.log(`\nReport saved to: ${REPORT_OUT}`);

  process.exit(result.summary.totalIssues > 0 ? 1 : 0);
})();
