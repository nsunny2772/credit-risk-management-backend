export const evidenceRequests = `
CREATE TABLE credit_risk.evidence_requests (
  id uuid PRIMARY KEY,
  case_id text NOT NULL REFERENCES credit_risk.review_cases,
  statement_id text NOT NULL REFERENCES credit_risk.statement_periods,
  request_key uuid NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fulfilled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  fulfilled_at timestamptz,
  UNIQUE (case_id, request_key),
  CHECK ((status = 'fulfilled') = (fulfilled_at IS NOT NULL))
);
CREATE UNIQUE INDEX open_statement_request ON credit_risk.evidence_requests(case_id, statement_id) WHERE status = 'open';
`;
