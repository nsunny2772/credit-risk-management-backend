export const schema = `
CREATE SCHEMA credit_risk;

CREATE TABLE credit_risk.borrowers (
  id text PRIMARY KEY,
  name text NOT NULL,
  assessment_date date NOT NULL,
  synthetic boolean NOT NULL DEFAULT true CHECK (synthetic)
);
CREATE TABLE credit_risk.accounts (
  id text PRIMARY KEY,
  borrower_id text NOT NULL REFERENCES credit_risk.borrowers ON DELETE CASCADE,
  label text NOT NULL,
  masked_number text NOT NULL,
  currency text NOT NULL CHECK (currency = 'INR')
);
CREATE TABLE credit_risk.loans (
  id text PRIMARY KEY,
  borrower_id text NOT NULL REFERENCES credit_risk.borrowers ON DELETE CASCADE,
  product text NOT NULL CHECK (product = 'business_term_loan'),
  principal_paise bigint NOT NULL CHECK (principal_paise > 0),
  opened_on date NOT NULL,
  scope jsonb NOT NULL
);
CREATE TABLE credit_risk.instalments (
  id text PRIMARY KEY,
  loan_id text NOT NULL REFERENCES credit_risk.loans ON DELETE CASCADE,
  due_on date NOT NULL,
  principal_paise bigint NOT NULL CHECK (principal_paise >= 0),
  interest_paise bigint NOT NULL CHECK (interest_paise >= 0),
  source_ref text NOT NULL,
  CHECK (principal_paise + interest_paise > 0)
);
CREATE TABLE credit_risk.repayments (
  id text PRIMARY KEY,
  instalment_id text NOT NULL REFERENCES credit_risk.instalments ON DELETE CASCADE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  posted_on date NOT NULL,
  verified_at timestamptz NOT NULL,
  source_ref text NOT NULL
);
CREATE TABLE credit_risk.transfers (
  id text PRIMARY KEY,
  account_id text NOT NULL REFERENCES credit_risk.accounts ON DELETE CASCADE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  received_on date NOT NULL,
  reference text NOT NULL,
  status text NOT NULL CHECK (status = 'unallocated'),
  source_ref text NOT NULL
);
CREATE TABLE credit_risk.statement_periods (
  id text PRIMARY KEY,
  account_id text NOT NULL REFERENCES credit_risk.accounts ON DELETE CASCADE,
  period date NOT NULL CHECK (extract(day FROM period) = 1),
  status text NOT NULL CHECK (status IN ('missing', 'pending_verification', 'verified')),
  source_ref text,
  verified_at timestamptz,
  UNIQUE (account_id, period),
  CHECK ((status = 'verified') = (verified_at IS NOT NULL)),
  CHECK (status <> 'verified' OR source_ref IS NOT NULL)
);
CREATE TABLE credit_risk.transactions (
  id text PRIMARY KEY,
  statement_id text NOT NULL REFERENCES credit_risk.statement_periods ON DELETE CASCADE,
  booked_on date NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise <> 0),
  description text NOT NULL,
  source_ref text NOT NULL
);
CREATE TABLE credit_risk.review_cases (
  id text PRIMARY KEY,
  borrower_id text NOT NULL REFERENCES credit_risk.borrowers ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('open', 'closed')),
  title text NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE TABLE credit_risk.policy_versions (
  id text PRIMARY KEY,
  issuer text NOT NULL,
  title text NOT NULL,
  version text NOT NULL,
  source_url text NOT NULL,
  retrieved_on date NOT NULL,
  effective_from date,
  assessment_date date,
  clause_ref text NOT NULL,
  passage text NOT NULL,
  scope text NOT NULL,
  configuration_status text NOT NULL CHECK (configuration_status IN ('source_verified', 'not_configured')),
  content_sha256 text NOT NULL,
  search_vector tsvector GENERATED ALWAYS AS (to_tsvector('english', title || ' ' || passage)) STORED
);
CREATE INDEX policy_search ON credit_risk.policy_versions USING gin(search_vector);
CREATE TABLE credit_risk.assessments (
  id text PRIMARY KEY,
  case_id text NOT NULL REFERENCES credit_risk.review_cases,
  assessed_at timestamptz NOT NULL,
  policy_version_id text NOT NULL REFERENCES credit_risk.policy_versions,
  inputs jsonb NOT NULL,
  results jsonb NOT NULL,
  evidence_refs jsonb NOT NULL
);
CREATE TABLE credit_risk.investigations (
  id text PRIMARY KEY,
  case_id text NOT NULL REFERENCES credit_risk.review_cases,
  agent text NOT NULL CHECK (agent IN ('repayment', 'cash_flow')),
  status text NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
  findings jsonb NOT NULL DEFAULT '[]',
  started_at timestamptz NOT NULL,
  completed_at timestamptz
);
CREATE INDEX accounts_borrower ON credit_risk.accounts(borrower_id);
CREATE INDEX loans_borrower ON credit_risk.loans(borrower_id);
CREATE INDEX instalments_loan ON credit_risk.instalments(loan_id);
CREATE INDEX repayments_instalment ON credit_risk.repayments(instalment_id);
CREATE INDEX cases_borrower ON credit_risk.review_cases(borrower_id);
`;
