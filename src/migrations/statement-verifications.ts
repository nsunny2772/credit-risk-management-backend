export const statementVerifications = `
CREATE TABLE credit_risk.statement_verifications (
  id uuid PRIMARY KEY,
  case_id text NOT NULL REFERENCES credit_risk.review_cases,
  document_id uuid NOT NULL REFERENCES credit_risk.statement_documents,
  extraction_id uuid NOT NULL REFERENCES credit_risk.statement_extractions,
  statement_id text NOT NULL UNIQUE REFERENCES credit_risk.statement_periods,
  request_key uuid NOT NULL,
  reviewed_values jsonb NOT NULL CHECK (jsonb_typeof(reviewed_values)='object'),
  verified_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor text NOT NULL DEFAULT 'synthetic-demo-review' CHECK (actor='synthetic-demo-review'),
  UNIQUE(case_id,request_key)
);
CREATE TRIGGER statement_verifications_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON credit_risk.statement_verifications FOR EACH STATEMENT EXECUTE FUNCTION credit_risk.reject_history_mutation();
CREATE TRIGGER statement_documents_no_truncate BEFORE TRUNCATE ON credit_risk.statement_documents FOR EACH STATEMENT EXECUTE FUNCTION credit_risk.reject_history_mutation();
CREATE TRIGGER statement_extractions_no_truncate BEFORE TRUNCATE ON credit_risk.statement_extractions FOR EACH STATEMENT EXECUTE FUNCTION credit_risk.reject_history_mutation();
`;
