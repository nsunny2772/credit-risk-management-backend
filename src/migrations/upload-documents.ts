export const uploadDocuments = `
CREATE TABLE underwriting.documents (
  organization_id uuid NOT NULL REFERENCES underwriting.organizations,
  id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('policy','borrower')),
  application_id uuid,
  document_type text NOT NULL,
  title text NOT NULL,
  policy_key text,
  policy_version text,
  product_code text,
  file_name text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('application/pdf','image/png','image/jpeg','text/csv')),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 20971520),
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  object_key text NOT NULL UNIQUE,
  storage_namespace text NOT NULL,
  status text NOT NULL DEFAULT 'awaiting_upload' CHECK (status IN ('awaiting_upload','stored')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  stored_at timestamptz,
  request_key uuid NOT NULL,
  request_hash text NOT NULL,
  PRIMARY KEY (organization_id,id),
  FOREIGN KEY (organization_id,application_id) REFERENCES underwriting.applications(organization_id,id),
  UNIQUE (organization_id,created_by,request_key),
  CHECK ((status='stored')=(stored_at IS NOT NULL)),
  CHECK ((kind='policy' AND application_id IS NULL AND document_type='policy' AND policy_key IS NOT NULL AND policy_version IS NOT NULL AND product_code IS NOT NULL AND media_type='application/pdf') OR (kind='borrower' AND application_id IS NOT NULL AND policy_key IS NULL AND policy_version IS NULL AND product_code IS NULL))
);
CREATE UNIQUE INDEX document_duplicates ON underwriting.documents(organization_id,kind,coalesce(application_id,'00000000-0000-0000-0000-000000000000'::uuid),document_type,coalesce(policy_key,''),coalesce(policy_version,''),coalesce(product_code,''),sha256);
CREATE INDEX document_listing ON underwriting.documents(organization_id,kind,application_id,id);
ALTER TABLE underwriting.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE underwriting.documents FORCE ROW LEVEL SECURITY;
CREATE POLICY document_tenant ON underwriting.documents USING (organization_id=nullif(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (organization_id=nullif(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION underwriting.protect_document() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' OR OLD.status='stored' OR NEW.organization_id<>OLD.organization_id OR NEW.id<>OLD.id OR (to_jsonb(NEW)-'status'-'stored_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'stored_at') OR NEW.status<>'stored' OR NEW.stored_at IS NULL THEN
    RAISE EXCEPTION 'Original document metadata is immutable';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_document BEFORE UPDATE OR DELETE ON underwriting.documents FOR EACH ROW EXECUTE FUNCTION underwriting.protect_document();
`;
