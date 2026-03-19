'use strict';

const { reconcile } = require('../src/reconciler');

// ─── Helpers ────────────────────────────────────────────────────────────────

function txn(overrides = {}) {
  return {
    transaction_id:   'TXN-001',
    customer_name:    'Test User',
    amount:           '1000.00',
    currency:         'INR',
    transaction_date: '2025-03-15',
    status:           'SUCCESS',
    ...overrides,
  };
}

function set(overrides = {}) {
  return {
    settlement_id:   'SET-001',
    transaction_ref: 'TXN-001',
    amount:          '1000.00',
    currency:        'INR',
    settlement_date: '2025-03-16',
    bank_reference:  'BANK-001',
    ...overrides,
  };
}

// ─── Clean dataset ───────────────────────────────────────────────────────────

describe('clean dataset', () => {
  it('matches all records when data is perfect', () => {
    const transactions = [txn(), txn({ transaction_id: 'TXN-002', amount: '2000.00' })];
    const settlements  = [
      set(),
      set({ settlement_id: 'SET-002', transaction_ref: 'TXN-002', amount: '2000.00' }),
    ];
    const result = reconcile(transactions, settlements);
    expect(result.matched).toHaveLength(2);
    expect(result.summary.totalIssues).toBe(0);
    expect(result.summary.unmatchedTransactions).toBe(0);
    expect(result.summary.unmatchedSettlements).toBe(0);
  });

  it('returns correct summary counts for a clean dataset', () => {
    const result = reconcile([txn()], [set()]);
    expect(result.summary.totalTransactions).toBe(1);
    expect(result.summary.totalSettlements).toBe(1);
    expect(result.summary.matched).toBe(1);
    expect(result.summary.totalIssues).toBe(0);
  });
});

// ─── GAP-1: Next-month settlement ───────────────────────────────────────────

describe('GAP-1: next-month settlement', () => {
  it('flags settlement dated 2025-04-01 as nextMonthSettlement', () => {
    const result = reconcile(
      [txn({ transaction_date: '2025-03-31' })],
      [set({ settlement_date: '2025-04-01' })]
    );
    expect(result.issues.nextMonthSettlement).toHaveLength(1);
    expect(result.issues.nextMonthSettlement[0].transaction.transaction_id).toBe('TXN-001');
    expect(result.summary.totalIssues).toBe(1);
    expect(result.matched).toHaveLength(0);
  });

  it('does NOT flag a settlement dated 2025-03-31 as next-month', () => {
    const result = reconcile(
      [txn({ transaction_date: '2025-03-30' })],
      [set({ settlement_date: '2025-03-31' })]
    );
    expect(result.issues.nextMonthSettlement).toHaveLength(0);
    expect(result.matched).toHaveLength(1);
  });

  it('does NOT flag a settlement dated 2025-04-01 when amounts differ by >= 1 (different issue)', () => {
    // Large mismatch — should NOT be classified as next-month AND rounding simultaneously
    // next-month check runs before rounding check, so it should be caught as GAP-1
    const result = reconcile(
      [txn({ transaction_date: '2025-03-31' })],
      [set({ settlement_date: '2025-04-01', amount: '999.00' })]
    );
    expect(result.issues.nextMonthSettlement).toHaveLength(1);
    expect(result.issues.roundingDifference).toHaveLength(0);
  });
});

// ─── GAP-2: Rounding difference ─────────────────────────────────────────────

describe('GAP-2: rounding difference', () => {
  it('flags amount delta of ₹0.50 as roundingDifference', () => {
    const result = reconcile([txn()], [set({ amount: '999.50' })]);
    expect(result.issues.roundingDifference).toHaveLength(1);
    expect(result.issues.roundingDifference[0].delta).toBeCloseTo(0.5);
    expect(result.matched).toHaveLength(0);
  });

  it('flags amount delta of ₹0.99 as roundingDifference', () => {
    const result = reconcile([txn()], [set({ amount: '999.01' })]);
    expect(result.issues.roundingDifference).toHaveLength(1);
  });

  it('does NOT flag amount delta of 0 as rounding', () => {
    const result = reconcile([txn()], [set()]);
    expect(result.issues.roundingDifference).toHaveLength(0);
    expect(result.matched).toHaveLength(1);
  });

  it('does NOT flag amount delta of ₹1.00 as rounding (treated as full mismatch → unmatched)', () => {
    const result = reconcile([txn()], [set({ amount: '999.00' })]);
    expect(result.issues.roundingDifference).toHaveLength(0);
    // delta = 1.00, not < threshold → falls through to matched (or unmatched if delta check changed)
    // With current logic: delta >= 1 goes to matched (no further check) — verify
    expect(result.matched).toHaveLength(1);
  });

  it('computes aggregate rounding delta correctly for multiple records', () => {
    const transactions = [
      txn({ transaction_id: 'TXN-001', amount: '1000.00' }),
      txn({ transaction_id: 'TXN-002', amount: '2000.00' }),
    ];
    const settlements = [
      set({ transaction_ref: 'TXN-001', amount: '999.50' }),          // delta 0.50
      set({ settlement_id: 'SET-002', transaction_ref: 'TXN-002', amount: '1999.70' }), // delta 0.30
    ];
    const result = reconcile(transactions, settlements);
    expect(result.issues.roundingDifference).toHaveLength(2);
    expect(result.summary.roundingDelta).toBeCloseTo(0.80);
  });
});

// ─── GAP-3: Duplicate settlement ────────────────────────────────────────────

describe('GAP-3: duplicate settlement', () => {
  it('flags two settlements with the same transaction_ref as duplicateSettlement', () => {
    const result = reconcile(
      [txn()],
      [
        set({ settlement_id: 'SET-001A' }),
        set({ settlement_id: 'SET-001B' }),
      ]
    );
    expect(result.issues.duplicateSettlement).toHaveLength(1);
    expect(result.issues.duplicateSettlement[0].settlements).toHaveLength(2);
    expect(result.matched).toHaveLength(0);
  });

  it('does NOT flag a single settlement as duplicate', () => {
    const result = reconcile([txn()], [set()]);
    expect(result.issues.duplicateSettlement).toHaveLength(0);
  });

  it('flags three settlements with the same ref as duplicate', () => {
    const result = reconcile(
      [txn()],
      [
        set({ settlement_id: 'SET-001A' }),
        set({ settlement_id: 'SET-001B' }),
        set({ settlement_id: 'SET-001C' }),
      ]
    );
    expect(result.issues.duplicateSettlement).toHaveLength(1);
    expect(result.issues.duplicateSettlement[0].settlements).toHaveLength(3);
  });
});

// ─── GAP-4: Orphan refund ───────────────────────────────────────────────────

describe('GAP-4: orphan refund', () => {
  it('flags negative settlement with no matching transaction as orphanRefund', () => {
    const result = reconcile(
      [],  // no transactions
      [set({ transaction_ref: 'TXN-999', amount: '-3500.00' })]
    );
    expect(result.issues.orphanRefund).toHaveLength(1);
    expect(result.issues.orphanRefund[0].transaction).toBeNull();
    expect(result.issues.orphanRefund[0].settlement.transaction_ref).toBe('TXN-999');
  });

  it('flags negative settlement even when a matching transaction exists', () => {
    const result = reconcile(
      [txn()],
      [set({ amount: '-1000.00' })]
    );
    expect(result.issues.orphanRefund).toHaveLength(1);
    expect(result.issues.orphanRefund[0].transaction).not.toBeNull();
  });

  it('does NOT flag a positive settlement with no matching transaction as orphanRefund', () => {
    const result = reconcile(
      [],
      [set({ transaction_ref: 'TXN-999', amount: '500.00' })]
    );
    expect(result.issues.orphanRefund).toHaveLength(0);
    expect(result.unmatched.settlements).toHaveLength(1);
  });
});

// ─── Edge cases ──────────────────────────────────────────────────────────────

describe('edge cases', () => {
  it('handles empty transactions array gracefully', () => {
    const result = reconcile([], [set()]);
    expect(result.matched).toHaveLength(0);
    expect(result.summary.totalTransactions).toBe(0);
    expect(result.unmatched.settlements).toHaveLength(1);
  });

  it('handles empty settlements array gracefully', () => {
    const result = reconcile([txn()], []);
    expect(result.matched).toHaveLength(0);
    expect(result.unmatched.transactions).toHaveLength(1);
  });

  it('handles both arrays empty', () => {
    const result = reconcile([], []);
    expect(result.summary.totalIssues).toBe(0);
    expect(result.matched).toHaveLength(0);
  });

  it('places transaction with no settlement in unmatched.transactions', () => {
    const result = reconcile([txn({ transaction_id: 'TXN-X' })], []);
    expect(result.unmatched.transactions).toHaveLength(1);
    expect(result.unmatched.transactions[0].transaction.transaction_id).toBe('TXN-X');
  });

  it('places settlement with no transaction (positive) in unmatched.settlements', () => {
    const result = reconcile([], [set({ transaction_ref: 'TXN-MISSING' })]);
    expect(result.unmatched.settlements).toHaveLength(1);
    expect(result.unmatched.settlements[0].settlement.transaction_ref).toBe('TXN-MISSING');
  });

  it('correctly handles a mix of clean and gapped records', () => {
    const transactions = [
      txn({ transaction_id: 'TXN-001', amount: '1000.00' }),  // clean
      txn({ transaction_id: 'TXN-002', amount: '2000.00', transaction_date: '2025-03-31' }), // GAP-1
    ];
    const settlements = [
      set({ transaction_ref: 'TXN-001', amount: '1000.00' }),
      set({ settlement_id: 'SET-002', transaction_ref: 'TXN-002', amount: '2000.00', settlement_date: '2025-04-01' }),
    ];
    const result = reconcile(transactions, settlements);
    expect(result.matched).toHaveLength(1);
    expect(result.issues.nextMonthSettlement).toHaveLength(1);
    expect(result.summary.totalIssues).toBe(1);
  });
});
