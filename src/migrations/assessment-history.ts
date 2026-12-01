export const assessmentHistory = `
ALTER TABLE credit_risk.assessments ADD COLUMN request_key uuid;
ALTER TABLE credit_risk.assessments ADD COLUMN sequence bigint GENERATED ALWAYS AS IDENTITY;
CREATE UNIQUE INDEX assessment_request_key ON credit_risk.assessments(case_id, request_key);
CREATE INDEX assessment_case_history ON credit_risk.assessments(case_id, sequence DESC);

CREATE FUNCTION credit_risk.reject_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Assessment and policy history is append-only';
END;
$$;
CREATE TRIGGER assessments_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON credit_risk.assessments
FOR EACH STATEMENT EXECUTE FUNCTION credit_risk.reject_history_mutation();
CREATE TRIGGER policy_versions_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON credit_risk.policy_versions
FOR EACH STATEMENT EXECUTE FUNCTION credit_risk.reject_history_mutation();
`;
