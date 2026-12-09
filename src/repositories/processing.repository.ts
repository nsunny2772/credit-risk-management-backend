import { v5 as policyId } from "uuid";

import {
  JOB_ERRORS,
  ProcessingStatus,
  JobErrorCategory,
} from "@consts/job.constants";
import {
  DocumentStatus,
  DocumentType,
  type DocumentRecord,
} from "@models/document.model";
import { policyDocumentJobId } from "@src/jobs/policyDocument.job";
import type {
  ProcessingRepository,
  ProcessingRepositoryDependencies,
  ProcessingEnqueueInput,
  ProcessingAttemptInput,
  ProcessingFinishInput,
  ProcessPolicyDocumentJob,
  RegisterProcessingInput,
} from "@src/types/job.types";
import createTenantService from "@services/tenant.service";
import { throwError } from "@utils/throw-error";

const { INVALID_DOCUMENT } = JOB_ERRORS;
export const registerDocumentProcessing = async ({
  db,
  document,
}: RegisterProcessingInput) => {
  if (document.type !== DocumentType.POLICY) return;
  const payload = {
    tenantId: document.organizationId,
    policyId: policyId(document.policyKey!, document.organizationId),
    policyVersionId: document.id,
    documentId: document.id,
  };
  const jobId = policyDocumentJobId(payload);
  await db.query(
    "INSERT INTO underwriting.document_processing (organization_id,document_id,policy_id,policy_version_id,job_id) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (organization_id,document_id) DO NOTHING",
    [
      payload.tenantId,
      payload.documentId,
      payload.policyId,
      payload.policyVersionId,
      jobId,
    ],
  );
};
const createProcessingRepository = ({
  database,
}: ProcessingRepositoryDependencies): ProcessingRepository => {
  const tenants = createTenantService(database);
  const getPayload = async ({
    identity,
    organizationId,
    documentId,
  }: ProcessingEnqueueInput) => {
    const payload = await tenants.authorized(
      identity,
      organizationId,
      ["owner", "admin"],
      async (db) => {
        const result = await db.query<ProcessPolicyDocumentJob>(
          `SELECT organization_id AS "tenantId",document_id AS "documentId",policy_id AS "policyId",policy_version_id AS "policyVersionId" FROM underwriting.document_processing WHERE organization_id=$1 AND document_id=$2`,
          [organizationId, documentId],
        );
        if (!result.rows[0]) {
          const { code, message } = INVALID_DOCUMENT;
          throwError(409, code, message);
        }
        return result.rows[0];
      },
    );
    return payload;
  };
  const markQueued = async ({
    identity,
    organizationId,
    documentId,
  }: ProcessingEnqueueInput) => {
    await tenants.authorized(
      identity,
      organizationId,
      ["owner", "admin"],
      async (db) => {
        await db.query(
          "UPDATE underwriting.document_processing SET status=$3,updated_at=now() WHERE organization_id=$1 AND document_id=$2 AND status=$4",
          [
            organizationId,
            documentId,
            ProcessingStatus.QUEUED,
            ProcessingStatus.UPLOADED,
          ],
        );
      },
    );
  };
  const begin = async ({ payload, token, attempt }: ProcessingAttemptInput) => {
    const document = await tenants.session(
      { subject: "background-worker" },
      payload.tenantId,
      async (db) => {
        const result = await db.query<
          DocumentRecord & { processingStatus: ProcessingStatus }
        >(
          `
        SELECT d.organization_id AS "organizationId", d.id, d.kind AS "type",d.application_id AS "applicationId", d.document_type AS "documentType",d.title,d.policy_key AS "policyKey",d.policy_version AS "policyVersion",d.product_code AS "productCode",d.file_name AS "fileName",d.media_type AS "mediaType",d.byte_size AS "byteSize",d.sha256,d.object_key AS "objectKey",d.storage_namespace AS "storageNamespace",d.status,d.created_by AS "createdBy",d.created_at AS "createdAt",d.stored_at AS "storedAt",p.status AS "processingStatus"
        FROM underwriting.document_processing p
        JOIN underwriting.documents d ON d.organization_id=p.organization_id AND d.id=p.document_id
        JOIN underwriting.policy_versions v ON v.organization_id=p.organization_id AND v.id=p.policy_version_id
        WHERE p.organization_id=$1 AND p.document_id=$2 AND p.policy_version_id=$3 AND p.policy_id=$4 AND p.job_id=$5
          AND v.original_object_key=d.object_key AND v.original_sha256=d.sha256 AND v.policy_key=d.policy_key AND v.version=d.policy_version
        FOR UPDATE OF p`,
          [
            payload.tenantId,
            payload.documentId,
            payload.policyVersionId,
            payload.policyId,
            policyDocumentJobId(payload),
          ],
        );
        const row = result.rows[0];
        if (
          !row ||
          row.type !== DocumentType.POLICY ||
          row.status !== DocumentStatus.STORED ||
          policyId(row.policyKey!, row.organizationId) !== payload.policyId
        ) {
          const { code, message } = INVALID_DOCUMENT;
          throwError(409, code, message);
        }
        if (row.processingStatus === ProcessingStatus.PROCESSED) return null;
        await db.query(
          "UPDATE underwriting.document_processing SET status=$3,attempt=$4,attempt_token=$5,error_category=NULL,updated_at=now() WHERE organization_id=$1 AND document_id=$2",
          [
            payload.tenantId,
            payload.documentId,
            ProcessingStatus.PROCESSING,
            attempt,
            token,
          ],
        );
        return row;
      },
    );
    return document;
  };
  const finish = async ({
    payload,
    token,
    status,
    errorCategory,
  }: ProcessingFinishInput) => {
    await tenants.session(
      { subject: "background-worker" },
      payload.tenantId,
      async (db) => {
        await db.query(
          "UPDATE underwriting.document_processing SET status=$3,error_category=$4,updated_at=now() WHERE organization_id=$1 AND document_id=$2 AND attempt_token=$5 AND status<>$6",
          [
            payload.tenantId,
            payload.documentId,
            status,
            errorCategory ?? null,
            token,
            ProcessingStatus.PROCESSED,
          ],
        );
      },
    );
  };
  const failTerminal = async (payload: ProcessPolicyDocumentJob) => {
    await tenants.session(
      { subject: "background-worker" },
      payload.tenantId,
      async (db) => {
        await db.query(
          "UPDATE underwriting.document_processing SET status=$6,error_category=$7,updated_at=now() WHERE organization_id=$1 AND document_id=$2 AND policy_version_id=$3 AND policy_id=$4 AND job_id=$5 AND status NOT IN ($8,$6)",
          [
            payload.tenantId,
            payload.documentId,
            payload.policyVersionId,
            payload.policyId,
            policyDocumentJobId(payload),
            ProcessingStatus.FAILED,
            JobErrorCategory.INFRASTRUCTURE_UNAVAILABLE,
            ProcessingStatus.PROCESSED,
          ],
        );
      },
    );
  };
  return { getPayload, markQueued, begin, finish, failTerminal };
};
export default createProcessingRepository;
