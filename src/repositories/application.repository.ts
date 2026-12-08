import { createHash } from "node:crypto";

import { v4 as uuid } from "uuid";

import type { DatabaseSession } from "@connection/database";
import type {
  Identity,
  LoanApplication,
  NewApplication,
  OrganizationRole,
  TenantContext,
} from "@models/underwriting.model";
import type { AppDatabase } from "@repositories/borrower.repository";
import createTenantService from "@services/tenant.service";
import { AppError } from "@utils/app-error";

const readRoles: OrganizationRole[] = [
  "owner",
  "admin",
  "analyst",
  "reviewer",
  "viewer",
];
const writeRoles: OrganizationRole[] = ["owner", "admin", "analyst"];
const columns = `id, organization_id AS "organizationId", borrower_name AS "borrowerName", borrower_type AS "borrowerType", product_code AS "productCode", requested_amount_paise::text AS "requestedAmountPaise", term_months AS "termMonths", purpose, currency, status, created_by AS "createdBy", created_at AS "createdAt"`;
const createApplicationRepository = (database: AppDatabase) => {
  const tenants = createTenantService(database);
  const audit = (
    db: DatabaseSession,
    actor: TenantContext,
    action: string,
    resourceId: string,
    details: unknown,
  ) =>
    db.query(
      "INSERT INTO underwriting.audit_events (organization_id,id,actor_subject,action,resource_id,details) VALUES ($1,$2,$3,$4,$5,$6)",
      [
        actor.organizationId,
        uuid(),
        actor.subject,
        action,
        resourceId,
        JSON.stringify(details),
      ],
    );
  const organizations = (identity: Identity) =>
    tenants.session(identity, "", async (db) => {
      const result = await db.query<{
        id: string;
        name: string;
        role: OrganizationRole;
      }>(
        `SELECT o.id, o.name, m.role FROM underwriting.memberships m JOIN underwriting.organizations o ON o.id=m.organization_id WHERE m.subject=$1 AND m.active ORDER BY o.name,o.id LIMIT 100`,
        [identity.subject],
      );
      return result.rows;
    });
  const createOrganization = async (identity: Identity, name: string) => {
    const id = uuid();
    return tenants.session(identity, id, async (db) => {
      await db.query(
        "INSERT INTO underwriting.organizations (id,name,created_by) VALUES ($1,$2,$3)",
        [id, name, identity.subject],
      );
      await db.query(
        "INSERT INTO underwriting.memberships (organization_id,subject,role) VALUES ($1,$2,'owner')",
        [id, identity.subject],
      );
      await audit(
        db,
        { ...identity, organizationId: id, role: "owner" },
        "organization_created",
        id,
        {},
      );
      return { id, name, role: "owner" as const };
    });
  };
  const list = (identity: Identity, organizationId: string, after?: string) =>
    tenants.authorized(identity, organizationId, readRoles, async (db) => {
      const result = await db.query<LoanApplication>(
        `SELECT ${columns} FROM underwriting.applications WHERE organization_id=$1 AND ($2::uuid IS NULL OR id > $2::uuid) ORDER BY id LIMIT 51`,
        [organizationId, after ?? null],
      );
      const rows = result.rows.slice(0, 50);
      return {
        applications: rows,
        nextCursor: result.rows.length > 50 ? rows.at(-1)!.id : null,
      };
    });
  const find = (identity: Identity, organizationId: string, id: string) =>
    tenants.authorized(identity, organizationId, readRoles, async (db) => {
      const result = await db.query<LoanApplication>(
        `SELECT ${columns} FROM underwriting.applications WHERE organization_id=$1 AND id=$2`,
        [organizationId, id],
      );
      if (!result.rows[0])
        throw new AppError(
          404,
          "APPLICATION_NOT_FOUND",
          "Loan application not found",
        );
      return result.rows[0];
    });
  const create = (
    identity: Identity,
    organizationId: string,
    input: NewApplication,
    requestKey: string,
  ) =>
    tenants.authorized(
      identity,
      organizationId,
      writeRoles,
      async (db, actor) => {
        const hash = createHash("sha256")
          .update(JSON.stringify(input))
          .digest("hex");
        await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
          `${organizationId}:${identity.subject}:${requestKey}`,
        ]);
        const previous = await db.query<
          LoanApplication & { requestHash: string }
        >(
          `SELECT ${columns}, request_hash AS "requestHash" FROM underwriting.applications WHERE organization_id=$1 AND created_by=$2 AND request_key=$3`,
          [organizationId, identity.subject, requestKey],
        );
        if (previous.rows[0]) {
          if (previous.rows[0].requestHash !== hash)
            throw new AppError(
              409,
              "REQUEST_KEY_CONFLICT",
              "This request key was already used for different loan details",
            );
          const { requestHash: _, ...application } = previous.rows[0];
          void _;
          return application;
        }
        const id = uuid();
        const result = await db.query<LoanApplication>(
          `INSERT INTO underwriting.applications (organization_id,id,borrower_name,borrower_type,product_code,requested_amount_paise,term_months,purpose,currency,created_by,request_key,request_hash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING ${columns}`,
          [
            organizationId,
            id,
            input.borrowerName,
            input.borrowerType,
            input.productCode,
            input.requestedAmountPaise,
            input.termMonths,
            input.purpose,
            input.currency,
            identity.subject,
            requestKey,
            hash,
          ],
        );
        await audit(db, actor, "application_created", id, {
          productCode: input.productCode,
        });
        return result.rows[0]!;
      },
    );
  return { organizations, createOrganization, list, find, create };
};
export type ApplicationRepository = ReturnType<
  typeof createApplicationRepository
>;
export default createApplicationRepository;
