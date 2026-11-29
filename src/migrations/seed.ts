export const seed = `
INSERT INTO credit_risk.borrowers VALUES ('B-2084', 'Kaveri Precision Works', '2026-09-04', true);
INSERT INTO credit_risk.accounts VALUES
('A-2084', 'B-2084', 'Operating account', '•••• 1842', 'INR');
INSERT INTO credit_risk.loans VALUES
('L-2084-1', 'B-2084', 'business_term_loan', 60000000, '2025-05-31', '{"lenderType":"commercial_bank","agricultural":false,"restructured":false,"governmentGuaranteed":false}'),
('L-2084-2', 'B-2084', 'business_term_loan', 30000000, '2025-12-31', '{"lenderType":"commercial_bank","agricultural":false,"restructured":false,"governmentGuaranteed":false}');
INSERT INTO credit_risk.instalments
SELECT 'I-1-' || to_char(d, 'YYYY-MM'), 'L-2084-1', d::date, 2000000, 400000,
 'synthetic:schedule/L-2084-1/' || to_char(d, 'YYYY-MM')
FROM (VALUES ('2026-04-30'::date), ('2026-05-31'::date), ('2026-06-30'::date), ('2026-07-31'::date), ('2026-08-31'::date), ('2026-09-30'::date)) AS dates(d);
INSERT INTO credit_risk.instalments
SELECT 'I-2-' || to_char(d, 'YYYY-MM'), 'L-2084-2', d::date, 1000000, 200000,
 'synthetic:schedule/L-2084-2/' || to_char(d, 'YYYY-MM')
FROM (VALUES ('2026-04-30'::date), ('2026-05-31'::date), ('2026-06-30'::date), ('2026-07-31'::date), ('2026-08-31'::date), ('2026-09-30'::date)) AS dates(d);
INSERT INTO credit_risk.repayments
SELECT 'R-' || id, id, principal_paise + interest_paise, due_on,
 (due_on::text || 'T12:00:00Z')::timestamptz, 'synthetic:ledger/' || id
FROM credit_risk.instalments
WHERE due_on <= '2026-09-04' AND id <> 'I-1-2026-05';
INSERT INTO credit_risk.transfers VALUES
('T-24000', 'A-2084', 2400000, '2026-08-28', 'SYN-UTR-24000', 'unallocated', 'synthetic:unallocated/T-24000');
INSERT INTO credit_risk.statement_periods VALUES
('S-2026-06', 'A-2084', '2026-06-01', 'verified', 'synthetic:statement/A-2084/2026-06', '2026-07-02T12:00:00Z'),
('S-2026-07', 'A-2084', '2026-07-01', 'verified', 'synthetic:statement/A-2084/2026-07', '2026-08-02T12:00:00Z'),
('S-2026-08', 'A-2084', '2026-08-01', 'missing', NULL, NULL);
INSERT INTO credit_risk.transactions VALUES
('TX-1', 'S-2026-06', '2026-06-10', 15000000, 'Customer receipts', 'synthetic:statement/A-2084/2026-06/page/1/row/1'),
('TX-2', 'S-2026-06', '2026-06-20', -9000000, 'Supplier payment', 'synthetic:statement/A-2084/2026-06/page/1/row/2'),
('TX-3', 'S-2026-07', '2026-07-10', 12000000, 'Customer receipts', 'synthetic:statement/A-2084/2026-07/page/1/row/1'),
('TX-4', 'S-2026-07', '2026-07-20', -8500000, 'Supplier payment', 'synthetic:statement/A-2084/2026-07/page/1/row/2');
INSERT INTO credit_risk.review_cases VALUES
('C-2084', 'B-2084', 'open', 'Repayment allocation and missing statement review', '2026-09-04T09:00:00Z');
`;
