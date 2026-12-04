export const statementDocuments = `
CREATE TABLE credit_risk.statement_documents (
  id uuid PRIMARY KEY,
  case_id text NOT NULL REFERENCES credit_risk.review_cases,
  request_id uuid NOT NULL REFERENCES credit_risk.evidence_requests,
  request_key uuid NOT NULL,
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 3145728),
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  width integer NOT NULL CHECK (width BETWEEN 1 AND 2500),
  height integer NOT NULL CHECK (height BETWEEN 1 AND 3500),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(case_id, request_key)
);
CREATE INDEX statement_documents_request ON credit_risk.statement_documents(request_id, created_at);
CREATE FUNCTION credit_risk.preserve_statement_document() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Statement source documents are preserved';
  END IF;
  IF ROW(NEW.id, NEW.case_id, NEW.request_id, NEW.request_key, NEW.content, NEW.sha256, NEW.width, NEW.height, NEW.created_at)
    IS DISTINCT FROM ROW(OLD.id, OLD.case_id, OLD.request_id, OLD.request_key, OLD.content, OLD.sha256, OLD.width, OLD.height, OLD.created_at) THEN
    RAISE EXCEPTION 'Statement source documents are immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER preserve_statement_document BEFORE UPDATE OR DELETE ON credit_risk.statement_documents FOR EACH ROW EXECUTE FUNCTION credit_risk.preserve_statement_document();
`;
