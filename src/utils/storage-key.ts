import { z } from "zod";

const id = (value: string) => z.string().uuid().parse(value);
export const buildPolicyDocumentKey = ({
  tenantId,
  policyId,
  versionId,
}: {
  tenantId: string;
  policyId: string;
  versionId: string;
}) =>
  `tenants/${id(tenantId)}/policies/${id(policyId)}/versions/${id(versionId)}/original.pdf`;
export const buildApplicationDocumentKey = ({
  tenantId,
  applicationId,
  documentId,
}: {
  tenantId: string;
  applicationId: string;
  documentId: string;
}) =>
  `tenants/${id(tenantId)}/applications/${id(applicationId)}/documents/${id(documentId)}/original`;
export const buildAssessmentReportKey = ({
  tenantId,
  assessmentId,
}: {
  tenantId: string;
  assessmentId: string;
}) => `tenants/${id(tenantId)}/reports/${id(assessmentId)}/report.pdf`;
