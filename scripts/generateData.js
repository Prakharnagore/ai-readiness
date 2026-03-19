'use strict';

const { stringify } = require('csv-stringify/sync');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

// Realistic Indian customer names
const CUSTOMERS = [
  'Amit Sharma', 'Priya Patel', 'Ravi Kumar', 'Meera Shah', 'Suresh Nair',
  'Deepa Iyer', 'Karan Mehta', 'Anjali Singh', 'Vijay Reddy', 'Neha Gupta',
  'Rohit Joshi', 'Sunita Verma', 'Arun Pillai', 'Kavita Rao', 'Manoj Tiwari',
  'Pooja Mishra', 'Sandeep Bose', 'Rekha Sinha', 'Harish Nambiar', 'Divya Menon',
  'Gaurav Aggarwal', 'Shruti Desai', 'Naveen Choudhary', 'Lakshmi Krishnan',
  'Pranav Deshpande', 'Shalini Kapoor',
];

// Fixed amounts for deterministic data
const AMOUNTS = [
  1500, 8200, 3400, 12500, 950, 22000, 4750, 18300, 6600, 33000,
  1200, 9100, 5500, 14700, 7800, 28000, 3200, 11400, 6000, 41500,
  2300, 16800, 8900, 5100, 19600, 7200,
];

// Transaction dates spread across March 1–29
const TXN_DATES = [
  '2025-03-01', '2025-03-02', '2025-03-03', '2025-03-04', '2025-03-05',
  '2025-03-06', '2025-03-07', '2025-03-08', '2025-03-10', '2025-03-11',
  '2025-03-12', '2025-03-13', '2025-03-14', '2025-03-15', '2025-03-17',
  '2025-03-18', '2025-03-19', '2025-03-20', '2025-03-21', '2025-03-22',
  '2025-03-24', '2025-03-25', '2025-03-26', '2025-03-27', '2025-03-28',
  '2025-03-29',
];

function addDay(dateStr, days = 1) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function pad(n) {
  return String(n).padStart(3, '0');
}

// ---- Build clean records (TXN-001 to TXN-026) ----
const transactions = [];
const settlements  = [];

for (let i = 0; i < 26; i++) {
  const id  = `TXN-${pad(i + 1)}`;
  const sid = `SET-${pad(i + 1)}`;
  const txnDate = TXN_DATES[i];

  transactions.push({
    transaction_id:   id,
    customer_name:    CUSTOMERS[i],
    amount:           AMOUNTS[i].toFixed(2),
    currency:         'INR',
    transaction_date: txnDate,
    status:           'SUCCESS',
  });

  settlements.push({
    settlement_id:   sid,
    transaction_ref: id,
    amount:          AMOUNTS[i].toFixed(2),
    currency:        'INR',
    settlement_date: addDay(txnDate, 1),
    bank_reference:  `BANK-REF-${pad(i + 1)}`,
  });
}

// ---- GAP-1: Next-month settlement (TXN-027) ----
transactions.push({
  transaction_id:   'TXN-027',
  customer_name:    'Ravi Kumar',
  amount:           '12000.00',
  currency:         'INR',
  transaction_date: '2025-03-31',
  status:           'SUCCESS',
});
settlements.push({
  settlement_id:   'SET-027',
  transaction_ref: 'TXN-027',
  amount:          '12000.00',
  currency:        'INR',
  settlement_date: '2025-04-01',   // <-- next month
  bank_reference:  'BANK-REF-027',
});

// ---- GAP-2: Rounding differences (TXN-028, TXN-029) ----
transactions.push({
  transaction_id:   'TXN-028',
  customer_name:    'Meera Shah',
  amount:           '5000.00',
  currency:         'INR',
  transaction_date: '2025-03-15',
  status:           'SUCCESS',
});
settlements.push({
  settlement_id:   'SET-028',
  transaction_ref: 'TXN-028',
  amount:          '4999.50',      // delta ₹0.50
  currency:        'INR',
  settlement_date: '2025-03-16',
  bank_reference:  'BANK-REF-028',
});

transactions.push({
  transaction_id:   'TXN-029',
  customer_name:    'Suresh Nair',
  amount:           '8750.00',
  currency:         'INR',
  transaction_date: '2025-03-18',
  status:           'SUCCESS',
});
settlements.push({
  settlement_id:   'SET-029',
  transaction_ref: 'TXN-029',
  amount:          '8749.70',      // delta ₹0.30
  currency:        'INR',
  settlement_date: '2025-03-19',
  bank_reference:  'BANK-REF-029',
});

// ---- GAP-3: Duplicate settlement entry (TXN-030) ----
transactions.push({
  transaction_id:   'TXN-030',
  customer_name:    'Deepa Iyer',
  amount:           '8000.00',
  currency:         'INR',
  transaction_date: '2025-03-20',
  status:           'SUCCESS',
});
settlements.push({
  settlement_id:   'SET-030A',
  transaction_ref: 'TXN-030',
  amount:          '8000.00',
  currency:        'INR',
  settlement_date: '2025-03-21',
  bank_reference:  'BANK-REF-030',
});
settlements.push({
  settlement_id:   'SET-030B',
  transaction_ref: 'TXN-030',   // <-- duplicate ref
  amount:          '8000.00',
  currency:        'INR',
  settlement_date: '2025-03-21',
  bank_reference:  'BANK-REF-030',
});

// ---- GAP-4: Orphan refund — no matching transaction ----
settlements.push({
  settlement_id:   'SET-999',
  transaction_ref: 'TXN-999',   // <-- does not exist in transactions
  amount:          '-3500.00',  // negative = refund
  currency:        'INR',
  settlement_date: '2025-03-22',
  bank_reference:  'BANK-REF-999',
});

// ---- Write CSVs ----
const txnHeaders  = ['transaction_id', 'customer_name', 'amount', 'currency', 'transaction_date', 'status'];
const setHeaders  = ['settlement_id', 'transaction_ref', 'amount', 'currency', 'settlement_date', 'bank_reference'];

fs.mkdirSync(DATA_DIR, { recursive: true });

fs.writeFileSync(
  path.join(DATA_DIR, 'transactions.csv'),
  stringify(transactions, { header: true, columns: txnHeaders })
);

fs.writeFileSync(
  path.join(DATA_DIR, 'settlements.csv'),
  stringify(settlements, { header: true, columns: setHeaders })
);

console.log(`Generated ${transactions.length} transactions → data/transactions.csv`);
console.log(`Generated ${settlements.length} settlements  → data/settlements.csv`);
console.log('\nPlanted gaps:');
console.log('  GAP-1 (next-month settlement) : TXN-027 → settled 2025-04-01');
console.log('  GAP-2 (rounding difference)   : TXN-028 (Δ₹0.50), TXN-029 (Δ₹0.30)');
console.log('  GAP-3 (duplicate settlement)  : TXN-030 → SET-030A + SET-030B');
console.log('  GAP-4 (orphan refund)         : SET-999 → TXN-999 (no matching transaction)');
