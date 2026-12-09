import { Entity, Column, PrimaryColumn } from "typeorm";

import type { ProcessingStatus, JobErrorCategory } from "@consts/job.constants";

@Entity({
  name: "document_processing",
  schema: "underwriting",
  synchronize: false,
})
export class ProcessingEntity {
  @PrimaryColumn({ type: "uuid", name: "organization_id" })
  organizationId: string;

  @PrimaryColumn({ type: "uuid", name: "document_id" })
  documentId: string;

  @Column({ type: "uuid", name: "policy_id" })
  policyId: string;

  @Column({ type: "uuid", name: "policy_version_id" })
  policyVersionId: string;

  @Column({ type: "text", name: "job_id" })
  jobId: string;

  @Column({ type: "text", default: "UPLOADED" })
  status: ProcessingStatus;

  @Column({ type: "integer", default: 0 })
  attempt: number;

  @Column({ type: "uuid", name: "attempt_token", nullable: true })
  attemptToken: string | null;

  @Column({ type: "text", name: "error_category", nullable: true })
  errorCategory: JobErrorCategory | null;

  @Column({ type: "timestamptz", name: "created_at", default: () => "now()" })
  createdAt: Date;

  @Column({ type: "timestamptz", name: "updated_at", default: () => "now()" })
  updatedAt: Date;
}
