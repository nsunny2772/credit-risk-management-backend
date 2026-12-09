import { Entity, Column, PrimaryColumn } from "typeorm";

@Entity({ name: "policy_versions", schema: "underwriting", synchronize: false })
export class PolicyVersionEntity {
  @PrimaryColumn({ type: "uuid", name: "organization_id" })
  organizationId: string;

  @PrimaryColumn({ type: "uuid" })
  id: string;

  @Column({ type: "text", name: "policy_key" })
  policyKey: string;

  @Column({ type: "text" })
  version: string;

  @Column({ type: "text", name: "product_code" })
  productCode: string;

  @Column({ type: "text" })
  title: string;

  @Column({ type: "text", name: "original_object_key" })
  originalObjectKey: string;

  @Column({ type: "text", name: "original_sha256" })
  originalSha256: string;

  @Column({ type: "text", default: "draft" })
  status: string;

  @Column({ type: "date", name: "effective_from", nullable: true })
  effectiveFrom: string | null;

  @Column({ type: "date", name: "effective_to", nullable: true })
  effectiveTo: string | null;

  @Column({ type: "text", name: "approved_by", nullable: true })
  approvedBy: string | null;

  @Column({ type: "timestamptz", name: "approved_at", nullable: true })
  approvedAt: Date | null;

  @Column({ type: "text", name: "created_by" })
  createdBy: string;

  @Column({ type: "timestamptz", name: "created_at", default: () => "now()" })
  createdAt: Date;
}
