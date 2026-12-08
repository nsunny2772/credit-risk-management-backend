export const underwriting = `
CREATE SCHEMA underwriting;
CREATE TABLE underwriting.organizations (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE underwriting.memberships (
  organization_id uuid NOT NULL REFERENCES underwriting.organizations,
  subject text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','admin','analyst','reviewer','viewer')),
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (organization_id, subject)
);
CREATE TABLE underwriting.applications (
  organization_id uuid NOT NULL REFERENCES underwriting.organizations,
  id uuid NOT NULL,
  borrower_name text NOT NULL CHECK (length(borrower_name) BETWEEN 1 AND 200),
  borrower_type text NOT NULL CHECK (borrower_type IN ('individual','sole_proprietor','partnership','company')),
  product_code text NOT NULL CHECK (length(product_code) BETWEEN 1 AND 100),
  requested_amount_paise bigint NOT NULL CHECK (requested_amount_paise > 0),
  term_months integer NOT NULL CHECK (term_months BETWEEN 1 AND 600),
  purpose text NOT NULL CHECK (length(purpose) BETWEEN 1 AND 2000),
  currency text NOT NULL CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','awaiting_evidence','ready_for_review','approved','rejected')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  request_key uuid NOT NULL,
  request_hash text NOT NULL,
  PRIMARY KEY (organization_id, id),
  UNIQUE (organization_id, created_by, request_key)
);
CREATE TABLE underwriting.audit_events (
  organization_id uuid NOT NULL REFERENCES underwriting.organizations,
  id uuid NOT NULL,
  actor_subject text NOT NULL,
  action text NOT NULL,
  resource_id uuid NOT NULL,
  details jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, id)
);
CREATE INDEX applications_recent ON underwriting.applications(organization_id, created_at DESC, id);
CREATE INDEX audit_recent ON underwriting.audit_events(organization_id, recorded_at DESC, id);
ALTER TABLE underwriting.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE underwriting.organizations FORCE ROW LEVEL SECURITY;
CREATE POLICY organization_read ON underwriting.organizations FOR SELECT USING (
  id = nullif(current_setting('app.tenant_id', true), '')::uuid OR
  EXISTS (SELECT 1 FROM underwriting.memberships m WHERE m.organization_id = id AND m.subject = current_setting('app.user_id', true) AND m.active)
);
CREATE POLICY organization_insert ON underwriting.organizations FOR INSERT WITH CHECK (
  id = nullif(current_setting('app.tenant_id', true), '')::uuid AND created_by = current_setting('app.user_id', true)
);
ALTER TABLE underwriting.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE underwriting.memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_read ON underwriting.memberships FOR SELECT USING (subject = current_setting('app.user_id', true));
CREATE POLICY membership_bootstrap ON underwriting.memberships FOR INSERT WITH CHECK (
  organization_id = nullif(current_setting('app.tenant_id', true), '')::uuid AND subject = current_setting('app.user_id', true) AND role = 'owner'
  AND EXISTS (SELECT 1 FROM underwriting.organizations o WHERE o.id = organization_id AND o.created_by = current_setting('app.user_id', true))
);
ALTER TABLE underwriting.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE underwriting.applications FORCE ROW LEVEL SECURITY;
CREATE POLICY application_tenant ON underwriting.applications USING (organization_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (organization_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
ALTER TABLE underwriting.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE underwriting.audit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_tenant_read ON underwriting.audit_events FOR SELECT USING (organization_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY audit_tenant_insert ON underwriting.audit_events FOR INSERT WITH CHECK (organization_id = nullif(current_setting('app.tenant_id', true), '')::uuid AND actor_subject = current_setting('app.user_id', true));
CREATE FUNCTION underwriting.protect_history() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Underwriting audit history is immutable'; END $$;
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE ON underwriting.audit_events FOR EACH ROW EXECUTE FUNCTION underwriting.protect_history();
`;
