export const statementExtractions = `
CREATE TABLE credit_risk.statement_extractions (
  id uuid PRIMARY KEY,
  case_id text NOT NULL REFERENCES credit_risk.review_cases,
  document_id uuid NOT NULL REFERENCES credit_risk.statement_documents,
  request_key uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('running','succeeded','failed')),
  result jsonb,
  error jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE(case_id,request_key),
  CHECK ((status='running') = (completed_at IS NULL)),
  CHECK ((status='succeeded') = (result IS NOT NULL)),
  CHECK ((status='failed') = (error IS NOT NULL))
);
CREATE INDEX extraction_document ON credit_risk.statement_extractions(document_id,created_at);
CREATE FUNCTION credit_risk.preserve_completed_extraction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' OR OLD.status <> 'running' THEN
    RAISE EXCEPTION 'Completed extraction history is immutable';
  END IF;
  IF ROW(NEW.id,NEW.case_id,NEW.document_id,NEW.request_key,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.case_id,OLD.document_id,OLD.request_key,OLD.created_at) THEN
    RAISE EXCEPTION 'Extraction provenance is immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER preserve_completed_extraction BEFORE UPDATE OR DELETE ON credit_risk.statement_extractions FOR EACH ROW EXECUTE FUNCTION credit_risk.preserve_completed_extraction();
`;
