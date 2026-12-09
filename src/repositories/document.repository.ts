import { createHash } from "node:crypto";

import { v4 as uuid, v5 as policyId } from "uuid";

import { registerDocumentProcessing } from "@repositories/processing.repository";
import { DocumentStatus, DocumentType } from "@models/document.model";
import type { DatabaseSession } from "@connection/database";
import type {
  DocumentRecord,
  DocumentContext,
  DocumentSelection,
  InitializeUploadInput,
  ListDocumentsInput,
} from "@models/document.model";
import type {
  OrganizationRole,
  TenantContext,
} from "@models/underwriting.model";
import type { AppDatabase } from "@repositories/borrower.repository";
import createTenantService from "@services/tenant.service";
import {
  buildPolicyDocumentKey,
  buildApplicationDocumentKey,
} from "@utils/storage-key";
import { AppError } from "@utils/app-error";

const readRoles: OrganizationRole[] = [
  "owner",
  "admin",
  "analyst",
  "reviewer",
  "viewer",
];
const columns = `organization_id AS "organizationId",id,kind AS "type",application_id AS "applicationId",document_type AS "documentType",title,policy_key AS "policyKey",policy_version AS "policyVersion",product_code AS "productCode",file_name AS "fileName",media_type AS "mediaType",byte_size AS "byteSize",sha256,object_key AS "objectKey",storage_namespace AS "storageNamespace",status,created_by AS "createdBy",created_at AS "createdAt",stored_at AS "storedAt",coalesce((SELECT p.status FROM underwriting.document_processing p WHERE p.organization_id=underwriting.documents.organization_id AND p.document_id=underwriting.documents.id),'not_started') AS "processingStatus"`;
const createDocumentRepository = (database: AppDatabase) => {
  const tenants = createTenantService(database);
  const writeRoles = (type: DocumentType): OrganizationRole[] =>
    type === DocumentType.POLICY
      ? ["owner", "admin"]
      : ["owner", "admin", "analyst"];
  const audit = ({
    db,
    actor,
    action,
    id,
  }: {
    db: DatabaseSession;
    actor: TenantContext;
    action: string;
    id: string;
  }) =>
    db.query(
      "INSERT INTO underwriting.audit_events (organization_id,id,actor_subject,action,resource_id,details) VALUES ($1,$2,$3,$4,$5,$6)",
      [actor.organizationId, uuid(), actor.subject, action, id, "{}"],
    );
  const findRow = async ({
    db,
    organizationId,
    id,
  }: {
    db: DatabaseSession;
    organizationId: string;
    id: string;
  }) => {
    const result = await db.query<DocumentRecord>(
      `SELECT ${columns} FROM underwriting.documents WHERE organization_id=$1 AND id=$2`,
      [organizationId, id],
    );
    if (!result.rows[0])
      throw new AppError(404, "DOCUMENT_NOT_FOUND", "Document not found");
    return result.rows[0];
  };
  const access = ({ identity, organizationId }: DocumentContext) =>
    tenants.authorized(
      identity,
      organizationId,
      readRoles,
      async () => undefined,
    );
  const list = ({
    identity,
    organizationId,
    type,
    applicationId,
    after,
  }: ListDocumentsInput) =>
    tenants.authorized(identity, organizationId, readRoles, async (db) => {
      if (type === DocumentType.BORROWER) {
        const application = await db.query(
          "SELECT id FROM underwriting.applications WHERE organization_id=$1 AND id=$2",
          [organizationId, applicationId],
        );
        if (!application.rows.length)
          throw new AppError(
            404,
            "APPLICATION_NOT_FOUND",
            "Loan application not found",
          );
      }
      const result = await db.query<DocumentRecord>(
        `SELECT ${columns} FROM underwriting.documents WHERE organization_id=$1 AND kind=$2 AND ($3::uuid IS NULL OR application_id=$3::uuid) AND ($4::uuid IS NULL OR id>$4::uuid) ORDER BY id LIMIT 51`,
        [organizationId, type, applicationId ?? null, after ?? null],
      );
      const documents = result.rows.slice(0, 50);
      return {
        documents,
        nextCursor: result.rows.length > 50 ? documents.at(-1)!.id : null,
      };
    });
  const reserve = ({
    identity,
    organizationId,
    input,
    key,
    namespace,
  }: InitializeUploadInput & { namespace: string }) =>
    tenants.authorized(
      identity,
      organizationId,
      writeRoles(input.type),
      async (db, actor) => {
        await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
          organizationId + ":documents",
        ]);
        const hash = createHash("sha256")
          .update(JSON.stringify(input))
          .digest("hex");
        const replay = await db.query<DocumentRecord & { requestHash: string }>(
          `SELECT ${columns},request_hash AS "requestHash" FROM underwriting.documents WHERE organization_id=$1 AND created_by=$2 AND request_key=$3`,
          [organizationId, identity.subject, key],
        );
        if (replay.rows[0]) {
          if (replay.rows[0].requestHash !== hash)
            throw new AppError(
              409,
              "REQUEST_KEY_CONFLICT",
              "This request key was used for different document details",
            );
          return replay.rows[0];
        }
        if (input.type === DocumentType.BORROWER) {
          const application = await db.query(
            "SELECT id FROM underwriting.applications WHERE organization_id=$1 AND id=$2",
            [organizationId, input.applicationId],
          );
          if (!application.rows.length)
            throw new AppError(
              404,
              "APPLICATION_NOT_FOUND",
              "Loan application not found",
            );
        }
        if (input.type === DocumentType.POLICY) {
          const versions = await db.query(
            "SELECT id FROM underwriting.policy_versions WHERE organization_id=$1 AND policy_key=$2 AND version=$3 UNION ALL SELECT id FROM underwriting.documents WHERE organization_id=$1 AND policy_key=$2 AND policy_version=$3",
            [organizationId, input.policyKey, input.policyVersion],
          );
          if (versions.rows.length)
            throw new AppError(
              409,
              "POLICY_VERSION_EXISTS",
              "This policy version already has an original or pending upload",
            );
        }
        const usage = await db.query<{ count: string; bytes: string }>(
          "SELECT count(*)::text AS count,coalesce(sum(byte_size),0)::text AS bytes FROM underwriting.documents WHERE organization_id=$1",
          [organizationId],
        );
        if (
          Number(usage.rows[0]!.count) >= 500 ||
          Number(usage.rows[0]!.bytes) + input.byteSize > 1024 * 1024 * 1024
        )
          throw new AppError(
            409,
            "DOCUMENT_CAPACITY",
            "Organization document capacity reached",
          );
        const applicationId =
          input.type === DocumentType.BORROWER ? input.applicationId : null;
        const policyKey =
          input.type === DocumentType.POLICY ? input.policyKey : null;
        const policyVersion =
          input.type === DocumentType.POLICY ? input.policyVersion : null;
        const productCode =
          input.type === DocumentType.POLICY ? input.productCode : null;
        const duplicate = await db.query(
          "SELECT id FROM underwriting.documents WHERE organization_id=$1 AND kind=$2 AND application_id IS NOT DISTINCT FROM $3::uuid AND document_type=$4 AND policy_key IS NOT DISTINCT FROM $5::text AND policy_version IS NOT DISTINCT FROM $6::text AND product_code IS NOT DISTINCT FROM $7::text AND sha256=$8",
          [
            organizationId,
            input.type,
            applicationId,
            input.documentType,
            policyKey,
            policyVersion,
            productCode,
            input.sha256,
          ],
        );
        if (duplicate.rows.length)
          throw new AppError(
            409,
            "DOCUMENT_DUPLICATE",
            "This document is already attached in this policy version or loan application",
          );
        const id = uuid();
        const objectKey =
          input.type === DocumentType.POLICY
            ? buildPolicyDocumentKey({
                tenantId: organizationId,
                policyId: policyId(input.policyKey, organizationId),
                versionId: id,
              })
            : buildApplicationDocumentKey({
                tenantId: organizationId,
                applicationId: input.applicationId,
                documentId: id,
              });
        const result = await db.query<DocumentRecord>(
          `INSERT INTO underwriting.documents (organization_id,id,kind,application_id,document_type,title,policy_key,policy_version,product_code,file_name,media_type,byte_size,sha256,object_key,storage_namespace,created_by,request_key,request_hash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING ${columns}`,
          [
            organizationId,
            id,
            input.type,
            applicationId,
            input.documentType,
            input.title,
            policyKey,
            policyVersion,
            productCode,
            input.fileName,
            input.mediaType,
            input.byteSize,
            input.sha256,
            objectKey,
            namespace,
            identity.subject,
            key,
            hash,
          ],
        );
        await audit({ db, actor, action: "document_upload_reserved", id });
        return result.rows[0]!;
      },
    );
  const find = ({
    identity,
    organizationId,
    id,
    write = false,
  }: DocumentSelection & { write?: boolean }) =>
    tenants.authorized(
      identity,
      organizationId,
      readRoles,
      async (db, actor) => {
        const document = await findRow({ db, organizationId, id });
        if (write && !writeRoles(document.type).includes(actor.role))
          throw new AppError(
            403,
            "FORBIDDEN",
            "You cannot upload this document",
          );
        return document;
      },
    );
  const complete = ({ identity, organizationId, id }: DocumentSelection) =>
    tenants.authorized(
      identity,
      organizationId,
      readRoles,
      async (db, actor) => {
        await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
          organizationId + ":document:" + id,
        ]);
        const document = await findRow({ db, organizationId, id });
        if (!writeRoles(document.type).includes(actor.role))
          throw new AppError(
            403,
            "FORBIDDEN",
            "You cannot upload this document",
          );
        if (document.status === DocumentStatus.STORED) {
          await registerDocumentProcessing({ db, document });
          return document;
        }
        const result = await db.query<DocumentRecord>(
          `UPDATE underwriting.documents SET status='stored',stored_at=now() WHERE organization_id=$1 AND id=$2 AND status='awaiting_upload' RETURNING ${columns}`,
          [organizationId, id],
        );
        if (document.type === DocumentType.POLICY) {
          const version = await db.query<{
            id: string;
            original_sha256: string;
            original_object_key: string;
          }>(
            "SELECT id,original_sha256,original_object_key FROM underwriting.policy_versions WHERE organization_id=$1 AND policy_key=$2 AND version=$3",
            [organizationId, document.policyKey, document.policyVersion],
          );
          if (version.rows.length)
            throw new AppError(
              409,
              "POLICY_VERSION_EXISTS",
              "This policy version already has an original",
            );
          await db.query(
            "INSERT INTO underwriting.policy_versions (organization_id,id,policy_key,version,product_code,title,original_object_key,original_sha256,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
            [
              organizationId,
              id,
              document.policyKey,
              document.policyVersion,
              document.productCode,
              document.title,
              document.objectKey,
              document.sha256,
              actor.subject,
            ],
          );
        }
        await registerDocumentProcessing({ db, document: result.rows[0]! });
        await audit({ db, actor, action: "document_original_stored", id });
        return result.rows[0]!;
      },
    );
  return { access, list, reserve, find, complete };
};
export type DocumentRepository = ReturnType<typeof createDocumentRepository>;
export default createDocumentRepository;
