import { z } from "zod";

export const maxDocumentBytes = 20 * 1024 * 1024;
const common = {
  title: z.string().trim().min(1).max(200),
  fileName: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[^/\\]+$/)
    .refine((name) =>
      Array.from(name).every(
        (char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127,
      ),
    ),
  byteSize: z.number().int().min(1).max(maxDocumentBytes),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
};
export const documentSchema = z.discriminatedUnion("kind", [
  z
    .object({
      ...common,
      kind: z.literal("policy"),
      documentType: z.literal("policy"),
      mediaType: z.literal("application/pdf"),
      policyKey: z.string().trim().min(1).max(100),
      policyVersion: z.string().trim().min(1).max(100),
      productCode: z.string().trim().min(1).max(100),
    })
    .strict()
    .refine(
      (input) => input.fileName.toLowerCase().endsWith(".pdf"),
      "Policy files must use the PDF extension",
    ),
  z
    .object({
      ...common,
      kind: z.literal("borrower"),
      applicationId: z.string().uuid(),
      documentType: z.enum([
        "bank_statement",
        "loan_history",
        "loan_schedule",
        "credit_bureau",
        "income_statement",
        "balance_sheet",
        "profit_loss",
        "tax_return",
        "gst_return",
        "other",
      ]),
      mediaType: z.enum([
        "application/pdf",
        "image/png",
        "image/jpeg",
        "text/csv",
      ]),
    })
    .strict(),
]);
export type NewDocument = z.infer<typeof documentSchema>;
export interface DocumentRecord {
  organizationId: string;
  id: string;
  kind: "policy" | "borrower";
  applicationId: string | null;
  documentType: string;
  title: string;
  policyKey: string | null;
  policyVersion: string | null;
  productCode: string | null;
  fileName: string;
  mediaType: string;
  byteSize: number;
  sha256: string;
  objectKey: string;
  storageNamespace: string;
  status: "awaiting_upload" | "stored";
  createdAt: string;
  storedAt: string | null;
  createdBy: string;
}
export const publicDocument = (row: DocumentRecord) => ({
  id: row.id,
  kind: row.kind,
  applicationId: row.applicationId,
  documentType: row.documentType,
  title: row.title,
  policyKey: row.policyKey,
  policyVersion: row.policyVersion,
  productCode: row.productCode,
  fileName: row.fileName,
  mediaType: row.mediaType,
  byteSize: row.byteSize,
  sha256: row.sha256,
  status:
    row.status === "stored"
      ? ("UPLOADED" as const)
      : ("UPLOAD_PENDING" as const),
  policyVersionId: row.kind === "policy" ? row.id : null,
  createdAt: row.createdAt,
  storedAt: row.storedAt,
  processingStatus: "not_started" as const,
});
