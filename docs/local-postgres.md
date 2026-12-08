# Local PostgreSQL development

Development now uses a local PostgreSQL database; Neon cloud settings are not used for application records. Preserve previous connection strings in a private ignored backup when switching `.env`.

Installed on this workstation: PostgreSQL 16, pgvector and pgAdmin Desktop. The service listens on localhost:5432. Application database: `credit_risk_underwriting`. Runtime login: `credit_risk_app`, without superuser/BYPASSRLS. Migration login: `credit_risk_owner`. Passwords are generated locally and stored only in ignored backend `.env`; never add them to documentation or source control.

`DATABASE_URL` selects the restricted runtime connection; `DATABASE_URL_UNPOOLED` selects the migration connection. Apply versioned migrations with `npm run db:migrate`. The pgvector extension must first be installed by a local database administrator. The migration owner then grants the runtime role USAGE on schema underwriting, SELECT on its tables and INSERT on organizations, memberships, applications and audit_events. Policy onboarding write privileges should be granted only when the corresponding approved workflow is implemented. The runtime must not own the tables or bypass RLS.

Launch pgAdmin Desktop from the application menu and register a server: host `127.0.0.1`, port `5432`, maintenance database `credit_risk_underwriting`, user `credit_risk_owner`. Use the local migration password from ignored `.env`; do not paste it into chat. The app uses the restricted runtime login. Tenant tables are protected even from ordinary table owners by FORCE ROW LEVEL SECURITY; scoped data inspection requires transaction-local tenant/user context. Do not disable RLS to browse data.

Existing cloud `.env` connection settings were retained in private `.env.before-local-postgres` backups. Test databases are separate and start with `underwriting_test_`; never point integration tests at the application database or a remote bank database.
