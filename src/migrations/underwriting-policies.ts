export const underwritingPolicies = `
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE underwriting.policy_versions (
  organization_id uuid NOT NULL REFERENCES underwriting.organizations,
  id uuid NOT NULL,
  policy_key text NOT NULL,
  version text NOT NULL,
  product_code text NOT NULL,
  title text NOT NULL,
  original_object_key text NOT NULL,
  original_sha256 text NOT NULL CHECK (original_sha256 ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','retired')),
  effective_from date,
  effective_to date,
  approved_by text,
  approved_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,policy_key,version),
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND effective_from IS NOT NULL))
);
CREATE TABLE underwriting.policy_chunks (
  organization_id uuid NOT NULL,
  id uuid NOT NULL,
  policy_version_id uuid NOT NULL,
  page_number integer NOT NULL CHECK (page_number > 0),
  clause_ref text NOT NULL,
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 24000),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  embedding vector(1024) NOT NULL,
  embedding_model text NOT NULL CHECK (embedding_model = 'BAAI/bge-m3'),
  embedding_revision text NOT NULL CHECK (embedding_revision ~ '^[a-f0-9]{40}$'),
  PRIMARY KEY (organization_id,id),
  FOREIGN KEY (organization_id,policy_version_id) REFERENCES underwriting.policy_versions(organization_id,id)
);
CREATE INDEX tenant_policy_filters ON underwriting.policy_versions(organization_id,product_code,status,effective_from);
CREATE INDEX tenant_policy_chunks ON underwriting.policy_chunks(organization_id,policy_version_id,embedding_revision);
ALTER TABLE underwriting.policy_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE underwriting.policy_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY policy_tenant ON underwriting.policy_versions USING (organization_id = nullif(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (organization_id = nullif(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE underwriting.policy_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE underwriting.policy_chunks FORCE ROW LEVEL SECURITY;
CREATE POLICY chunk_tenant ON underwriting.policy_chunks USING (organization_id = nullif(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (organization_id = nullif(current_setting('app.tenant_id',true),'')::uuid);
CREATE TRIGGER immutable_policy_chunks BEFORE UPDATE OR DELETE ON underwriting.policy_chunks FOR EACH ROW EXECUTE FUNCTION underwriting.protect_history();
`;
