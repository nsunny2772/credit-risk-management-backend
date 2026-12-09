import { Entity, Column, PrimaryColumn } from "typeorm";

import type { NewApplication } from "@models/underwriting.model";

@Entity({ name: "applications", schema: "underwriting", synchronize: false })
export class ApplicationEntity {
  @PrimaryColumn({ type: "uuid", name: "organization_id" })
  organizationId: string;

  @PrimaryColumn({ type: "uuid" })
  id: string;

  @Column({ type: "text", name: "borrower_name" })
  borrowerName: string;

  @Column({ type: "text", name: "borrower_type" })
  borrowerType: NewApplication["borrowerType"];

  @Column({ type: "text", name: "product_code" })
  productCode: string;

  @Column({ type: "bigint", name: "requested_amount_paise" })
  requestedAmountPaise: string;

  @Column({ type: "integer", name: "term_months" })
  termMonths: number;

  @Column({ type: "text" })
  purpose: string;

  @Column({ type: "text" })
  currency: "INR";

  @Column({ type: "text", default: "draft" })
  status: string;

  @Column({ type: "text", name: "created_by" })
  createdBy: string;

  @Column({ type: "timestamptz", name: "created_at", default: () => "now()" })
  createdAt: Date;

  @Column({ type: "uuid", name: "request_key" })
  requestKey: string;

  @Column({ type: "text", name: "request_hash" })
  requestHash: string;
}
