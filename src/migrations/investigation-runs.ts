export const investigationRuns = `
CREATE TABLE credit_risk.investigation_runs (
  id uuid PRIMARY KEY,
  case_id text NOT NULL REFERENCES credit_risk.review_cases(id),
  request_key uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  state jsonb NOT NULL,
  UNIQUE(case_id, request_key)
);
CREATE INDEX investigation_runs_case ON credit_risk.investigation_runs(case_id, created_at DESC);
CREATE TABLE credit_risk.investigation_events (
  sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES credit_risk.investigation_runs(id),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  event jsonb NOT NULL
);
CREATE TRIGGER investigation_events_immutable BEFORE UPDATE OR DELETE OR TRUNCATE
ON credit_risk.investigation_events FOR EACH STATEMENT EXECUTE FUNCTION credit_risk.reject_history_mutation();
`;
