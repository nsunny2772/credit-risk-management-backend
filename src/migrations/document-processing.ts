export const documentProcessing = `
CREATE TABLE underwriting.document_processing (
  organization_id uuid NOT NULL,
  document_id uuid NOT NULL,
  policy_id uuid NOT NULL,
  policy_version_id uuid NOT NULL,
  job_id text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'UPLOADED' CHECK (status IN ('UPLOADED','QUEUED','PROCESSING','PROCESSED','FAILED')),
  attempt integer NOT NULL DEFAULT 0 CHECK (attempt >= 0),
  attempt_token uuid,
  error_category text CHECK (error_category IN ('INVALID_PAYLOAD','INVALID_DOCUMENT','STORAGE_UNAVAILABLE','INFRASTRUCTURE_UNAVAILABLE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,document_id),
  UNIQUE (organization_id,policy_version_id),
  FOREIGN KEY (organization_id,document_id) REFERENCES underwriting.documents(organization_id,id),
  FOREIGN KEY (organization_id,policy_version_id) REFERENCES underwriting.policy_versions(organization_id,id)
);
ALTER TABLE underwriting.document_processing ENABLE ROW LEVEL SECURITY;
ALTER TABLE underwriting.document_processing FORCE ROW LEVEL SECURITY;
CREATE POLICY processing_tenant ON underwriting.document_processing USING (organization_id=nullif(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (organization_id=nullif(current_setting('app.tenant_id',true),'')::uuid);
`;
