## Find the solution for below problem

# Payments Reconciliation System

## Background
A payments company's books don't balance at month end. Their platform records every transaction the moment a customer pays. The bank batches and settles funds 1–2 days later. At month end, every transaction should have a matching settlement — but they don't match. Find out why and show where the gaps are.

## What I Need You to Do

### 1. Generate Test Data
No files are provided — generate realistic sample data yourself for the month of March 2025.

Create two datasets:
- **transactions.csv** — what the payment platform recorded (transaction_id, customer_name, amount, currency, transaction_date, status)
- **settlements.csv** — what the bank recorded (settlement_id, transaction_ref, amount, currency, settlement_date, bank_reference)

Plant exactly these 4 gap types in the data:
- A transaction that settled the following month
- A rounding difference that only shows when amounts are summed
- A duplicate entry in one dataset
- A refund with no matching original transaction

### 2. Build a Reconciliation System
Build a working system that:
- Reads both datasets
- Matches transactions against settlements
- Detects and clearly flags all 4 gap types
- Outputs a report showing every issue found
- Shows a summary of matched vs unmatched records

### 3. Build a Simple Dashboard
Build a browser-based dashboard where someone can upload both CSV files and instantly see:
- Summary numbers (total transactions, settlements, matched, unmatched, issues)
- A clear visual breakdown of every gap found with issue type highlighted

### 4. Write Test Cases
Write test cases that verify your reconciliation logic works correctly for all 4 gap types and for a clean dataset with no issues.

### 5. Production Risk
After building, give me 3 sentences on what this system would get wrong in a real production environment.

## My Assumptions
- Currency is INR
- A refund is identified by a negative amount in settlements
- Rounding difference threshold is less than ₹1
- Month end is defined as March 31, 2025
- Transaction IDs are unique in the platform dataset

## Deliverables
- transactions.csv
- settlements.csv
- Working reconciliation script
- Browser-based dashboard (single HTML file)
- Test cases
- 3 sentences on production risks


# Solution